import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getAllDocs, getDocBySlug } from '@/app/lib/docs';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  const docs = getAllDocs();
  return [{ slug: [] }, ...docs.map((d) => ({ slug: d.slug }))];
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const doc = getDocBySlug(slug);
  return { title: (doc?.title || '文档') + ' - 看鸡宝' };
}

export default async function DocPage({ params }) {
  const { slug } = await params;
  const arr = Array.isArray(slug) ? slug : [];

  if (arr.length === 0) {
    const docs = getAllDocs();
    return (
      <article className="docs-content">
        <h1>看鸡宝 文档</h1>
        <p>这里收录使用指南与命令行工具说明。左侧选择章节开始阅读。</p>
        <div className="docs-index">
          <h2>全部章节</h2>
          <ul>
            {docs.map((d) => (
              <li key={d.slug.join('/')}>
                <a href={'/docs/' + d.slug.join('/')}>{d.label || d.title}</a>
              </li>
            ))}
          </ul>
        </div>
      </article>
    );
  }

  const doc = getDocBySlug(arr);
  if (!doc) notFound();

  return (
    <article className="docs-content">
      <Markdown remarkPlugins={[remarkGfm]}>{doc.body}</Markdown>
    </article>
  );
}