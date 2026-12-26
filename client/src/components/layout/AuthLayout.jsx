import { motion } from 'framer-motion';
import { BellRing, ShieldCheck, Zap } from 'lucide-react';
import { Logo } from './Sidebar';
import { ThemeToggle } from './ThemeToggle';

const FEATURES = [
  {
    icon: Zap,
    title: 'Live availability',
    text: 'Stock counts update the moment anyone books or returns.',
  },
  {
    icon: BellRing,
    title: 'Instant requests',
    text: 'Reserve units in seconds and get notified on every change.',
  },
  {
    icon: ShieldCheck,
    title: 'Staff approvals',
    text: 'Lab staff confirm, track and close every loan.',
  },
];

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-navy via-navy-800 to-blue-700 p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl" />
        <Logo />
        <div className="relative my-auto max-w-md space-y-8">
          <div className="space-y-3">
            <h2 className="text-4xl font-semibold leading-tight tracking-tight">
              Borrow lab equipment without the paperwork.
            </h2>
            <p className="text-blue-100/80">
              COMSATS University Islamabad’s resource booking service for students and lab staff.
            </p>
          </div>
          <ul className="space-y-5">
            {FEATURES.map(({ icon: Icon, title: t, text }, i) => (
              <motion.li
                key={t}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.1 }}
                className="flex gap-4"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <p className="font-medium">{t}</p>
                  <p className="text-sm text-blue-100/70">{text}</p>
                </div>
              </motion.li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-blue-200/60">
          © {new Date().getFullYear()} CUI ResourceHub
        </p>
      </section>

      <section className="relative flex items-center justify-center p-6 sm:p-12">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm space-y-6"
        >
          <div className="space-y-1.5">
            <div className="mb-6 lg:hidden">
              <div className="inline-block rounded-2xl bg-navy p-3">
                <Logo />
              </div>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
          {children}
        </motion.div>
      </section>
    </div>
  );
}
