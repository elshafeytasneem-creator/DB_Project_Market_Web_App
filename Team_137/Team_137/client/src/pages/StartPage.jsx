import { useEffect, useLayoutEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

const roles = [
  { name: 'Customer', role: 'customer', number: '01', eyebrow: 'FOR EVERYDAY DISCOVERIES', title: 'Your neighborhood,\ndelivered.', description: 'From the meal you are craving to the essentials you need, discover local restaurants and pharmacies in one place.', visual: 'craving' },
  { name: 'Partner', role: 'partner', number: '02', eyebrow: 'FOR LOCAL BUSINESSES', title: 'Good things grow\ntogether.', description: 'Bring your restaurant or pharmacy closer to your community. Manage your business, products, and performance with ease.', visual: 'storefront' },
  { name: 'Rider', role: 'rider', number: '03', eyebrow: 'FOR PEOPLE IN MOTION', title: 'Make every\nroute matter.', description: 'Be the connection between great local businesses and the people who love them. Your next delivery starts here.', visual: 'route' },
  { name: 'Admin', role: 'admin', number: '04', eyebrow: 'FOR THE PEOPLE BEHIND IT ALL', title: 'A better view\nof the whole picture.', description: 'Keep the marketplace moving with the tools to support businesses, customers, riders, and neighborhoods.', visual: 'orbit' },
];

function RoleArtwork({ type }) {
  return <div className={'role-art role-art--' + type} aria-hidden="true">
    <div className="art-orbit art-orbit-one" /><div className="art-orbit art-orbit-two" /><div className="art-orbit art-orbit-three" />
    {type === 'craving' && <><div className="art-tile art-tile-main"><span className="art-symbol">✳</span><small>THE DAILY EDIT</small><strong>Good food.<br />Good mood.</strong><span className="art-line">LOCAL FAVORITES ↗</span></div><div className="art-float art-float-top">✦ &nbsp; Made nearby</div><div className="art-float art-float-bottom"><span>✚</span> Everyday essentials</div></>}
    {type === 'storefront' && <><div className="shop-illustration"><div className="shop-awning"><i /><i /><i /><i /><i /></div><div className="shop-window"><span>✳</span><small>OPEN FOR<br />GOOD THINGS</small></div></div><div className="art-float art-float-top">✦ &nbsp; Your local spot</div><div className="art-float art-float-bottom">↗ &nbsp; Growing together</div></>}
    {type === 'route' && <><div className="route-line" /><div className="map-pin pin-one">●</div><div className="map-pin pin-two">✦</div><div className="rider-badge">↗<small>ON THE<br />MOVE</small></div><div className="art-float art-float-bottom">● &nbsp; Your neighborhood, connected</div></>}
    {type === 'orbit' && <><div className="orbit-core">✳</div><div className="orbit-node node-one">⌂</div><div className="orbit-node node-two">✚</div><div className="orbit-node node-three">↗</div><div className="art-float art-float-bottom">● &nbsp; All together, locally</div></>}
  </div>;
}

export default function StartPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useLayoutEffect(() => {
    if (loading || user) return;
    const nodes = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }), { threshold: 0.12 });
    nodes.forEach((node) => observer.observe(node));
    document.documentElement.classList.add('reveal-ready');
    return () => { observer.disconnect(); document.documentElement.classList.remove('reveal-ready'); };
  }, [loading, user]);
  useEffect(() => {
    if (loading || user || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const move = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        document.querySelector('.hero-grid')?.style.setProperty('transform', 'translateY(' + Math.min(window.scrollY * .15, 100) + 'px)');
        frame = 0;
      });
    };
    window.addEventListener('scroll', move, { passive: true });
    return () => { window.removeEventListener('scroll', move); if (frame) cancelAnimationFrame(frame); };
  }, [loading, user]);
  if (loading) return <main className="loading-screen"><div className="spinner-border" role="status"><span className="visually-hidden">Loading</span></div></main>;
  if (user) return <Navigate to={'/dashboard/' + user.role} replace />;

  function tilt(event) {
    if (window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--tilt-x', ((event.clientY - bounds.top) / bounds.height - .5) * -3 + 'deg');
    event.currentTarget.style.setProperty('--tilt-y', ((event.clientX - bounds.left) / bounds.width - .5) * 4 + 'deg');
  }
  function resetTilt(event) { event.currentTarget.style.setProperty('--tilt-x', '0deg'); event.currentTarget.style.setProperty('--tilt-y', '0deg'); }

  return <main className="landing">
    <div className="landing-shell">
      <header className="landing-nav"><a className="brand" href="#top" aria-label="Local Delivery home"><span className="brand-mark">✳</span><span>local<span className="brand-dot">.</span></span></a><nav aria-label="Main navigation"><a href="#roles">Find your place</a></nav><a className="nav-cta" href="#roles">Get started <span>↗</span></a></header>
      <section className="hero" id="top"><div className="hero-grid" /><div className="hero-glow" /><div className="hero-content"><h1>All the good things.<br /><em>Closer to you.</em></h1><p>Great meals, everyday essentials, and the people who bring them to your door. Your local world, all in one place.</p><a className="button-light" href="#roles">Explore the marketplace <span>↗</span></a></div><div className="hero-bottom"><span>BUILT AROUND YOUR NEIGHBORHOOD</span><span>SCROLL TO EXPLORE &nbsp; ↓</span></div></section>
      <section className="roles-section" id="roles"><div className="section-heading reveal"><div><span className="section-kicker">FOUR WAYS TO BELONG</span><h2>There’s a place<br /><em>for you here.</em></h2></div><p>One neighborhood. Many moving parts.<br />Choose how you want to get started.</p></div>
        {roles.map((item) => <article className={'role-card role-card--' + item.role + ' reveal'} key={item.role} onPointerMove={tilt} onPointerLeave={resetTilt} onClick={(event) => { if (!event.target.closest('a')) navigate('/login/' + item.role); }}><div className="role-copy"><div className="role-meta"><span>{item.eyebrow}</span><span>{item.number} / 04</span></div><div className="role-main"><span className="role-label">{item.name}</span><h3>{item.title}</h3><p>{item.description}</p><div className="role-actions"><Link className="button-light" to={'/login/' + item.role}>Continue as {item.name} <span>↗</span></Link>{item.role !== 'admin' && <Link className="text-action" to={'/register/' + item.role}>Create account <span>↗</span></Link>}</div></div><div className="role-foot">LOCAL DELIVERY MARKETPLACE <span>✳</span></div></div><RoleArtwork type={item.visual} /></article>)}
      </section>
      <section className="closing-section"><span className="section-kicker">GOOD THINGS HAPPEN LOCALLY</span><h2>A little closer.<br /><em>A lot more connected.</em></h2><a className="button-light" href="#roles">Find your place <span>↗</span></a></section>
      <footer className="landing-footer"><a className="brand" href="#top"><span className="brand-mark">✳</span><span>local<span className="brand-dot">.</span></span></a><p>Made for the places and people around you.</p><span>LOCAL DELIVERY MARKETPLACE &nbsp; © {new Date().getFullYear()}</span></footer>
    </div>
  </main>;
}
