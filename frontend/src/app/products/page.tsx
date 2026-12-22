import { Sidebar } from '@/components/Sidebar';

const products = [
  {
    name: 'iStocks',
    url: 'https://istocks.codes',
    description: 'Build, test & execute your trading strategies.',
  },
  {
    name: 'Infinitest',
    url: 'https://infinitest.tech',
    description: 'An AI platform for test generation and animated math videos.',
  },
];

export default function ProductsPage() {
  return (
    <div className="app-page">
      <Sidebar />
      <main className="w-full flex-1 px-4 pb-16 pt-20 md:px-8 md:pt-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <div>
            <p className="app-kicker mb-1.5">Ecosystem</p>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
              Products
            </h1>
            <p className="mt-1 text-sm text-[var(--secondary)]">
              Platforms built and owned by <span className="font-medium text-[var(--foreground)]">infinwork.app</span>.
            </p>
          </div>

          <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {products.map((product) => (
              <article key={product.name} className="app-card app-card-interactive p-5">
                <h2 className="text-base font-semibold text-[var(--foreground)]">{product.name}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--secondary)]">{product.description}</p>
                <a
                  href={product.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-strong)] transition-opacity hover:opacity-80"
                >
                  {product.url}
                  <span aria-hidden="true">→</span>
                </a>
              </article>
            ))}
          </section>

          <section className="app-card p-5">
            <p className="text-xs text-[var(--muted)]">Founder &amp; Product Lead</p>
            <p className="mt-1 text-base font-semibold text-[var(--foreground)]">Priyanshu</p>
          </section>
        </div>
      </main>
    </div>
  );
}
