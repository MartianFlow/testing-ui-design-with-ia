import React from 'react';
import Header from './Header.tsx';
import Sidebar, { Page } from './Sidebar.tsx';

const style: Record<string, React.CSSProperties> = {
  wrapper: {
    display: 'flex',
    flexDirection: 'column',
    minHeight: '100vh',
  },
  body: {
    display: 'flex',
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 32,
    overflowY: 'auto',
    maxHeight: 'calc(100vh - 65px)',
  },
};

interface LayoutProps {
  activePage: Page;
  onPageChange: (page: Page) => void;
  children: React.ReactNode;
}

export default function Layout({ activePage, onPageChange, children }: LayoutProps) {
  return (
    <div style={style.wrapper}>
      <Header />
      <div style={style.body}>
        <Sidebar active={activePage} onChange={onPageChange} />
        <main style={style.content}>{children}</main>
      </div>
    </div>
  );
}
