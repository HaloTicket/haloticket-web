import type { ReactNode } from 'react';

export function SettingsCard({ title, description, icon, className = '', action, children }:
  { title: string; description?: string; icon?: ReactNode; className?: string; action?: ReactNode; children: ReactNode }) {
  return <section className={'settings-card app-bg-card ' + className}>
    <header className="settings-card-header">
      <div className="settings-card-heading">{icon && <span className="settings-card-icon" aria-hidden="true">{icon}</span>}<div><h2>{title}</h2>{description && <p>{description}</p>}</div></div>
      {action}
    </header>
    {children}
  </section>;
}
