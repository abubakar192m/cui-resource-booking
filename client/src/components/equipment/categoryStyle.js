import { Bot, Cpu, FlaskConical, Gauge, Laptop, Microscope, Package } from 'lucide-react';

const STYLES = {
  microscopy: { icon: Microscope, gradient: 'from-violet-500 to-fuchsia-500' },
  electronics: { icon: Cpu, gradient: 'from-blue-500 to-cyan-500' },
  computing: { icon: Laptop, gradient: 'from-indigo-500 to-blue-600' },
  measurement: { icon: Gauge, gradient: 'from-amber-500 to-orange-500' },
  chemistry: { icon: FlaskConical, gradient: 'from-emerald-500 to-teal-500' },
  robotics: { icon: Bot, gradient: 'from-rose-500 to-pink-500' },
};

export const categoryStyle = (category = '') =>
  STYLES[category.toLowerCase()] ?? { icon: Package, gradient: 'from-slate-500 to-slate-700' };
