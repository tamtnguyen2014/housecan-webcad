# HouseCan WebCAD

> **Cập nhật:** dev/nghia-22-10

## 🛠️ Tech Stack

- **Node.js** 22
- **TypeScript**
- **Next.js** (Demo app)

## 📋 Lưu ý quan trọng

### Import Paths

Sử dụng **Relative Path** thay vì **alias** trong module:

✅ **Sử dụng:**

```typescript
import { FloorPlan } from '../../FloorPlan';
```

❌ **Thay vì:**

```typescript
import { FloorPlan } from '@/FloorPlan';
```

## 🚀 Cài đặt

### Yêu cầu hệ thống

- **Node.js** >= 22.0.0

### 1. Cài đặt dependencies

```bash
# Cài đặt dependencies cho root project
npm install

# Cài đặt dependencies cho demo app
cd demo-webcad/
npm install
```

### 2. Chạy development

```bash
# Chạy demo app
cd demo-webcad/
npm run dev
```

## 🏗️ Build & Deploy

### Build Package

```bash
# Build package chính
npm run build
```

### Build Demo App

```bash
# Build demo app
cd demo-webcad/
npm run build
```

### ⚠️ Lưu ý khi Deploy

Khi deploy, cần build cả 2:

- Root package (`npm run build`)
- Demo app (`cd demo-webcad/ && npm run build`)

Kiểm tra kỹ để đảm bảo không có lỗi build.


####