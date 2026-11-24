import { ArrowRight, ClipboardList, LockKeyhole } from 'lucide-react';
import { Link } from 'react-router-dom';
import Logo from '../components/brand/Logo.jsx';
import './HomePage.css';

const DESTINATIONS = [
  {
    to: '/pesquisa/recepcao',
    label: 'Responder à pesquisa pública',
    description: 'Avalie sua experiência no hospital.',
    icon: ClipboardList,
  },
  {
    to: '/login',
    label: 'Entrar na área administrativa',
    description: 'Acesso para usuários autorizados.',
    icon: LockKeyhole,
  },
];

export default function HomePage() {
  return (
    <main className="home">
      <section className="home-card" aria-labelledby="home-title">
        <Logo className="home-logo" />
        <h1 id="home-title">Experiência do paciente</h1>
        <p className="home-subtitle">Escolha como deseja continuar.</p>

        <nav className="home-actions" aria-label="Escolha de acesso">
          {DESTINATIONS.map(({ to, label, description, icon: Icon }) => (
            <Link className="home-action" key={to} to={to}>
              <Icon className="home-action__icon" size={22} aria-hidden="true" />
              <span className="home-action__text">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              <ArrowRight className="home-action__arrow" size={19} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      </section>
    </main>
  );
}
