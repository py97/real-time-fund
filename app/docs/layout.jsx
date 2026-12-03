import { getAllDocs, GROUP_TITLES } from '@/app/lib/docs';
import DocsSidebar from '@/app/components/DocsSidebar';
import './docs.css';

export const metadata = {
  title: '文档 - 看鸡宝',
  description: '看鸡宝使用文档与命令行工具说明'
};

export default function DocsLayout({ children }) {
  const docs = getAllDocs().map((d) => ({
    ...d,
    groupTitle: GROUP_TITLES[d.group] || d.group
  }));

  return (
    <div className="docs-shell">
      <header className="docs-head">
        <a className="docs-brand" href="/">看鸡宝</a>
        <span className="docs-brand-sep">/</span>
        <span className="docs-brand-sub">文档</span>
      </header>
      <div className="docs-body">
        <DocsSidebar docs={docs} />
        <main className="docs-main">{children}</main>
      </div>
    </div>
  );
}