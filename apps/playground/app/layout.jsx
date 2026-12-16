import './style.css';
export const metadata = {
  title: 'Unistore - One storage API. Every cloud.',
  description: 'The unified TypeScript SDK for cloud storage.',
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
