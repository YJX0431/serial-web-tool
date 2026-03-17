// 串口调试工具 - Web Serial API 实现

let port;
let reader;
let writer;
let readableStreamClosed;
let writableStreamClosed;
let keepReading = false;
let autoSendInterval = null;
let rxBytesCount = 0;
let txBytesCount = 0;
let receiveBuffer = [];
let receiveTimer = null;
const RECEIVE_TIMEOUT = 20; // 接收超时时间 20ms

// DOM 元素
const openPortBtn = document.getElementById('openPort');
const closePortBtn = document.getElementById('closePort');
const sendBtn = document.getElementById('sendData');
const baudRateSelect = document.getElementById('baudRate');
const dataBitsSelect = document.getElementById('dataBits');
const stopBitsSelect = document.getElementById('stopBits');
const paritySelect = document.getElementById('parity');
const portStatus = document.getElementById('portStatus');
const receiveArea = document.getElementById('receiveArea');
const sendArea = document.getElementById('sendArea');
const sendHexCheckbox = document.getElementById('sendHex');
const sendNewLineCheckbox = document.getElementById('sendNewLine');
const autoSendCheckbox = document.getElementById('autoSend');
const autoSendIntervalInput = document.getElementById('autoSendInterval');
const addCRLFCheckbox = document.getElementById('addCRLF');
const receiveHexCheckbox = document.getElementById('receiveHex');
const autoScrollCheckbox = document.getElementById('autoScroll');
const showTimeCheckbox = document.getElementById('showTime');
const showSendCheckbox = document.getElementById('showSend');
const pauseReceiveCheckbox = document.getElementById('pauseReceive');
const clearReceiveBtn = document.getElementById('clearReceive');
const clearSendBtn = document.getElementById('clearSend');
const rxBytesSpan = document.getElementById('rxBytes');
const txBytesSpan = document.getElementById('txBytes');
const quickSendButtons = document.getElementById('quickSendButtons');

// 快速发送按钮数据
const quickSendData = [
    { label: 'Hello', data: 'Hello' },
    { label: 'AT', data: 'AT' },
    { label: 'AT+RST', data: 'AT+RST' },
    { label: 'AT+GMR', data: 'AT+GMR' },
    { label: 'AT+GSLP', data: 'AT+GSLP' },
    { label: 'AT+CIFSR', data: 'AT+CIFSR' },
    { label: 'AT+CIPMUX', data: 'AT+CIPMUX' },
    { label: 'AT+CIPMODE', data: 'AT+CIPMODE' },
];

// 初始化快速发送按钮
function initQuickSendButtons() {
    quickSendButtons.innerHTML = '';
    quickSendData.forEach(item => {
        const btn = document.createElement('button');
        btn.className = 'quick-send-btn';
        btn.textContent = item.label;
        btn.addEventListener('click', () => {
            sendArea.value = item.data;
            send();
        });
        quickSendButtons.appendChild(btn);
    });
}

// 显示提示信息
function showToast(message, duration = 3000) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, duration);
}

// 更新串口状态显示
function updatePortStatus(status) {
    portStatus.textContent = `串口状态: ${status}`;
    if (status === '已连接') {
        portStatus.classList.add('connected');
        portStatus.classList.remove('disconnected');
    } else {
        portStatus.classList.add('disconnected');
        portStatus.classList.remove('connected');
    }
}

// 更新字节数统计
function updateStats() {
    rxBytesSpan.textContent = rxBytesCount;
    txBytesSpan.textContent = txBytesCount;
}

// 字符串转十六进制
function stringToHex(str) {
    let hex = '';
    for (let i = 0; i < str.length; i++) {
        hex += str.charCodeAt(i).toString(16).padStart(2, '0').toUpperCase();
    }
    return hex;
}

// 十六进制转字符串
function hexToString(hex) {
    let str = '';
    for (let i = 0; i < hex.length; i += 2) {
        const code = parseInt(hex.substr(i, 2), 16);
        if (code >= 32 && code <= 126) {
            str += String.fromCharCode(code);
        } else {
            str += '.';
        }
    }
    return str;
}

// 十六进制字符串转字节数组
function hexStringToBytes(hexStr) {
    // 移除空格
    hexStr = hexStr.replace(/\s/g, '');
    // 确保偶数长度
    if (hexStr.length % 2 !== 0) {
        hexStr = '0' + hexStr;
    }

    const bytes = [];
    for (let i = 0; i < hexStr.length; i += 2) {
        bytes.push(parseInt(hexStr.substr(i, 2), 16));
    }
    return new Uint8Array(bytes);
}

// 字节数组转十六进制字符串
function bytesToHexString(bytes) {
    return Array.from(bytes)
        .map(b => b.toString(16).padStart(2, '0').toUpperCase())
        .join(' ');
}

// 获取时间戳
function getTimestamp() {
    const now = new Date();
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const seconds = now.getSeconds().toString().padStart(2, '0');
    const milliseconds = now.getMilliseconds().toString().padStart(3, '0');
    return `[${hours}:${minutes}:${seconds}.${milliseconds}]`;
}

// 添加到接收区域
function appendToReceiveArea(displayData, type = 'RX') {
    if (pauseReceiveCheckbox.checked) {
        return;
    }

    const showTime = showTimeCheckbox.checked;
    const timestamp = showTime ? getTimestamp() : '';

    // 添加数据类型标识
    let prefix = showTime ? timestamp + ' ' : '';
    if (type === 'TX') {
        prefix += '发→◇';
    } else {
        prefix += '收←◆';
    }

    receiveArea.value += prefix + displayData + '\n';

    if (autoScrollCheckbox.checked) {
        receiveArea.scrollTop = receiveArea.scrollHeight;
    }
}

// 打开串口
async function openPort() {
    if (!('serial' in navigator)) {
        showToast('您的浏览器不支持 Web Serial API，请使用 Chrome 或 Edge 浏览器');
        return;
    }

    try {
        port = await navigator.serial.requestPort();

        const options = {
            baudRate: parseInt(baudRateSelect.value),
            dataBits: parseInt(dataBitsSelect.value),
            stopBits: parseInt(stopBitsSelect.value),
            parity: paritySelect.value,
        };

        await port.open(options);

        updatePortStatus('已连接');
        openPortBtn.disabled = true;
        closePortBtn.disabled = false;
        sendBtn.disabled = false;

        // 禁用设置选项
        baudRateSelect.disabled = true;
        dataBitsSelect.disabled = true;
        stopBitsSelect.disabled = true;
        paritySelect.disabled = true;

        showToast('串口已成功连接');

        // 开始读取数据
        keepReading = true;
        readData();

    } catch (error) {
        console.error('打开串口失败:', error);
        showToast('打开串口失败: ' + error.message);
    }
}

// 关闭串口
async function closePort() {
    try {
        keepReading = false;

        // 清除接收定时器
        if (receiveTimer) {
            clearTimeout(receiveTimer);
            receiveTimer = null;
        }

        // 释放 reader
        if (reader) {
            try {
                reader.releaseLock();
            } catch (e) {
                console.log('Reader already released');
            }
            reader = null;
        }

        // 等待一段时间让读取循环退出
        await new Promise(resolve => setTimeout(resolve, 100));

        // 关闭 port
        if (port) {
            await port.close();
            port = null;
        }

        // 清空接收缓冲区
        receiveBuffer = [];

        // 停止自动发送
        if (autoSendInterval) {
            clearInterval(autoSendInterval);
            autoSendInterval = null;
        }

        updatePortStatus('未连接');
        openPortBtn.disabled = false;
        closePortBtn.disabled = true;
        sendBtn.disabled = true;

        // 启用设置选项
        baudRateSelect.disabled = false;
        dataBitsSelect.disabled = false;
        stopBitsSelect.disabled = false;
        paritySelect.disabled = false;

        showToast('串口已关闭');

    } catch (error) {
        console.error('关闭串口失败:', error);
        showToast('关闭串口失败: ' + error.message);
    }
}

// 读取数据
async function readData() {
    while (port && port.readable && keepReading) {
        try {
            reader = port.readable.getReader();

            while (true) {
                const { value, done } = await reader.read();

                if (done) {
                    break;
                }

                if (value) {
                    // value 是 Uint8Array
                    rxBytesCount += value.length;
                    updateStats();

                    // 将数据添加到缓冲区
                    receiveBuffer.push(value);

                    // 清除之前的定时器
                    if (receiveTimer) {
                        clearTimeout(receiveTimer);
                    }

                    // 设置新的定时器，超时后显示缓冲区的数据
                    receiveTimer = setTimeout(() => {
                        // 合并缓冲区中的所有数据
                        const mergedArray = new Uint8Array(receiveBuffer.reduce((acc, arr) => acc + arr.length, 0));
                        let offset = 0;
                        receiveBuffer.forEach(arr => {
                            mergedArray.set(arr, offset);
                            offset += arr.length;
                        });

                        // 清空缓冲区
                        receiveBuffer = [];

                        // 根据显示模式处理数据
                        let displayData;
                        if (receiveHexCheckbox.checked) {
                            displayData = bytesToHexString(mergedArray);
                        } else {
                            displayData = new TextDecoder().decode(mergedArray);
                        }

                        appendToReceiveArea(displayData, 'RX');
                    }, RECEIVE_TIMEOUT);
                }
            }

        } catch (error) {
            if (keepReading) {
                console.error('读取数据错误:', error);
                showToast('读取数据错误: ' + error.message);
            }
        } finally {
            if (reader) {
                reader.releaseLock();
            }
        }
    }
}

// 发送数据
async function send() {
    if (!port || !port.writable) {
        showToast('串口未连接');
        return;
    }

    let dataToSend = sendArea.value.trim();

    if (!dataToSend) {
        showToast('请输入要发送的数据');
        return;
    }

    try {
        writer = port.writable.getWriter();

        let dataArray;

        if (sendHexCheckbox.checked) {
            // 十六进制发送
            dataArray = hexStringToBytes(dataToSend);
        } else {
            // 文本发送
            dataArray = new TextEncoder().encode(dataToSend);
        }

        // 加回车换行
        if (addCRLFCheckbox.checked) {
            const crlf = new TextEncoder().encode('\r\n');
            const combined = new Uint8Array(dataArray.length + crlf.length);
            combined.set(dataArray, 0);
            combined.set(crlf, dataArray.length);
            dataArray = combined;
        }

        // 加新行
        if (sendNewLineCheckbox.checked) {
            const newline = new TextEncoder().encode('\n');
            const combined = new Uint8Array(dataArray.length + newline.length);
            combined.set(dataArray, 0);
            combined.set(newline, dataArray.length);
            dataArray = combined;
        }

        await writer.write(dataArray);

        txBytesCount += dataArray.length;
        updateStats();

        await writer.releaseLock();

        showToast('数据已发送');

        // 如果勾选了显示发送数据，也添加到接收区域
        if (showSendCheckbox.checked) {
            let sentDisplayData;
            if (sendHexCheckbox.checked) {
                sentDisplayData = bytesToHexString(dataArray);
            } else {
                sentDisplayData = new TextDecoder().decode(dataArray);
            }
            appendToReceiveArea(sentDisplayData, 'TX');
        }

    } catch (error) {
        console.error('发送数据失败:', error);
        showToast('发送数据失败: ' + error.message);
    }
}

// 自动发送
function toggleAutoSend() {
    if (autoSendCheckbox.checked) {
        autoSendIntervalInput.disabled = false;
        const interval = parseInt(autoSendIntervalInput.value);

        if (interval < 100) {
            showToast('自动发送间隔不能小于 100ms');
            autoSendCheckbox.checked = false;
            return;
        }

        autoSendInterval = setInterval(() => {
            send();
        }, interval);

        showToast(`自动发送已启动，间隔: ${interval}ms`);
    } else {
        autoSendIntervalInput.disabled = true;

        if (autoSendInterval) {
            clearInterval(autoSendInterval);
            autoSendInterval = null;
        }

        showToast('自动发送已停止');
    }
}

// 事件监听器
openPortBtn.addEventListener('click', openPort);
closePortBtn.addEventListener('click', closePort);
sendBtn.addEventListener('click', send);
clearReceiveBtn.addEventListener('click', () => {
    receiveArea.value = '';
    rxBytesCount = 0;
    txBytesCount = 0;
    updateStats();
});
clearSendBtn.addEventListener('click', () => {
    sendArea.value = '';
});

autoSendCheckbox.addEventListener('change', toggleAutoSend);
autoSendIntervalInput.addEventListener('change', () => {
    if (autoSendCheckbox.checked) {
        // 重启自动发送
        clearInterval(autoSendInterval);
        const interval = parseInt(autoSendIntervalInput.value);
        autoSendInterval = setInterval(() => {
            send();
        }, interval);
        showToast(`自动发送间隔已更新: ${interval}ms`);
    }
});

// 发送区域支持 Ctrl+Enter 发送
sendArea.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        send();
    }
});

// 串口断开时自动清理
navigator.serial.addEventListener('disconnect', (event) => {
    if (port && port === event.target) {
        showToast('串口已断开连接');
        closePort();
    }
});

// 初始化
initQuickSendButtons();
showToast('欢迎使用网页串口调试工具');
