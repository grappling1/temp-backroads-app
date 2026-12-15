type Props = {
  title: string;
  image?: string;
  children: React.ReactNode;
};

export function SimplePage({ title, image = "/photography/ai-correspondence.jpg", children }: Props) {
  return (
    <>
      <section className="page-hero" style={{ ["--hero-image" as string]: `url(${image})` }}>
        <div className="container">
          <h1>{title}</h1>
        </div>
      </section>
      <section className="content-section">
        <div className="container" style={{ maxWidth: 820 }}>
          {children}
        </div>
      </section>
    </>
  );
}
