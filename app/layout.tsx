import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EchoTwin · AI 分身情感陪伴原型',
  description: '问卷匹配 + 风格校准 + 双向 AI 分身聊天的开源原型',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
