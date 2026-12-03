'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { isArray, isString } from 'lodash';

export default function DocsSidebar({ docs }) {
  const pathname = usePathname() || '';
  if (!isArray(docs)) return null;

  const groups = [];
  docs.forEach((d) => {
    const g = isString(d.group) ? d.group : '';
    let bucket = groups.find((x) => x.key === g);
    if (!bucket) {
      bucket = { key: g, title: d.groupTitle || '总览', items: [] };
      groups.push(bucket);
    }
    bucket.items.push(d);
  });

  return (
    <nav className="docs-sidebar" aria-label="文档导航">
      <Link href="/docs" className={'docs-side-link docs-side-home' + (pathname === '/docs' ? ' active' : '')}>
        文档首页
      </Link>
      {groups.map((g) => (
        <div className="docs-side-group" key={g.key || 'root'}>
          <p className="docs-side-title">{g.title}</p>
          <ul>
            {g.items.map((d) => {
              const href = '/docs/' + d.slug.join('/');
              const active = pathname === href;
              return (
                <li key={href}>
                  <Link href={href} className={'docs-side-link' + (active ? ' active' : '')}>
                    {d.label || d.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}