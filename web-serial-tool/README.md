# 网页串口调试工具

基于 Web Serial API 的网页版串口调试工具，功能类似 SSCOM。

## 功能特性

- 串口连接/断开
- 数据收发（支持十六进制和文本模式）
- 自动发送功能
- 收发字节统计
- 时间戳显示
- 接收超时合并（20ms）

## 快速开始

1. 使用 Chrome 或 Edge 浏览器打开本网页
2. 点击"打开串口"按钮连接设备
3. 配置波特率等参数
4. 开始发送和接收数据

## 部署到公网

### 方法一：Netlify（推荐，最简单）

1. 访问 https://www.netlify.com/ 注册/登录
2. 点击 "Add new site" → "Deploy manually"
3. 将本文件夹拖拽到上传区域
4. 等待上传完成，获得公网地址

### 方法二：GitHub Pages

1. 创建 GitHub 仓库
2. 上传本文件夹中的三个文件：
   - index.html
   - styles.css
   - serial.js
3. 进入仓库 Settings → Pages
4. 启用 Pages 服务，获得访问地址

## 注意事项

- 必须使用 HTTPS 协议访问
- 推荐使用 Chrome 或 Edge 浏览器
- 需要浏览器授权访问串口设备
