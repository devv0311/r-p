import { policies } from "@/components/site/content";
export default function Policies() {
  return (
    <div className="wrap section prose">
      <h1>Policies & Transparent Disclosures</h1>
      <nav className="flow" aria-label="Disclosures">
        {policies.map(([name], i) => (
          <a className="pill blue" key={name} href={"#policy-" + i}>
            {name}
          </a>
        ))}
      </nav>
      {policies.map(([name, title, copy], i) => (
        <section key={name} id={"policy-" + i}>
          <h2>{title}</h2>
          <p>{copy}</p>
        </section>
      ))}
    </div>
  );
}
