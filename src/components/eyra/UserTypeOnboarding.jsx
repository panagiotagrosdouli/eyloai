import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { base44 } from '@/api/base44Client';
import { USER_TYPE_OPTIONS } from '@/lib/persona';
import { findStarterGoal, STARTER_GOALS } from '@/lib/onboarding-goals.mjs';
import { useNavigate } from 'react-router-dom';
import { Sparkles, ArrowRight, Loader2 } from 'lucide-react';

/**
 * First-time onboarding modal: asks user who they are.
 * Shown once; dismissed by saving user_type to their profile.
 */
export default function UserTypeOnboarding({ onComplete = () => {} }) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(null);
  const [selectedGoal, setSelectedGoal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    if (!selected || !selectedGoal || saving) return;
    setSaving(true);
    setError('');
    try {
      const goal = findStarterGoal(selectedGoal);
      if (!goal) throw new Error('Choose a starting goal to continue.');
      const existingGoals = await base44.entities.LifeGoal.filter({ title: goal.title }, '-updated_date', 1);
      if (!existingGoals.length) {
        await base44.entities.LifeGoal.create({
          title: goal.title,
          area: goal.area,
          status: 'active',
          description: 'Starter goal selected during EYLO onboarding.',
          milestones: [],
        });
      }
      const existingTasks = await base44.entities.LifeTask.filter({ title: goal.taskTitle }, '-updated_date', 1);
      if (!existingTasks.length) {
        await base44.entities.LifeTask.create({
          title: goal.taskTitle,
          description: goal.taskDescription,
          status: 'todo',
          priority: 'normal',
          recurrence: 'none',
          area: goal.area,
          kind: goal.taskKind,
          due_date: null,
        });
      }
      await base44.auth.updateMe({ user_type: selected });
      onComplete();
      navigate(goal.href);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'We could not save your role. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[200] flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(12px)' }}
      >
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', damping: 25, stiffness: 280 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="eylo-onboarding-title"
          className="w-full max-w-lg bg-background border border-border/80 rounded-2xl overflow-hidden"
          style={{ boxShadow: '0 0 80px -15px hsla(210,100%,55%,0.3)' }}
        >
          {/* Header */}
          <div className="px-6 py-6 text-center border-b border-border/40">
            <div className="w-14 h-14 rounded-2xl overflow-hidden bg-white mx-auto mb-4 animate-pulse-glow">
              <img src="/brand/eyra.png" alt="EYRA" className="w-full h-full object-contain" />
            </div>
            <h2 id="eylo-onboarding-title" className="font-heading font-bold text-xl text-foreground mb-1">Welcome to EYLO</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">Choose your role and one small goal. EYLO will save it and a matching private task, then open the tool for your next step.</p>
          </div>

          <section className="px-5 pt-4" aria-labelledby="eylo-onboarding-goal-title">
            <h3 id="eylo-onboarding-goal-title" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">What would you like to start?</h3>
            <div className="grid gap-2 sm:grid-cols-3">
              {STARTER_GOALS.map(goal => (
                <button
                  key={goal.id}
                  type="button"
                  aria-pressed={selectedGoal === goal.id}
                  onClick={() => setSelectedGoal(goal.id)}
                  className={`min-h-16 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selectedGoal === goal.id ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-secondary/20 text-foreground hover:border-primary/30'}`}
                >{goal.label}</button>
              ))}
            </div>
          </section>

          {/* Options */}
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto">
            {USER_TYPE_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setSelected(opt.value)}
                className={`flex flex-col items-start gap-1.5 p-4 rounded-xl border text-left transition-all ${
                  selected === opt.value
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-secondary/20 hover:border-primary/30 hover:bg-primary/5'
                }`}
              >
                <span className="text-xl">{opt.emoji}</span>
                <p className={`text-sm font-semibold ${selected === opt.value ? 'text-primary' : 'text-foreground'}`}>{opt.label}</p>
                <p className="text-[11px] text-muted-foreground leading-tight">{opt.desc}</p>
              </button>
            ))}
          </div>

          {/* CTA */}
          <div className="px-6 py-4 border-t border-border/40">
            {error && <p role="alert" className="mb-3 rounded-lg border border-red-500/20 bg-red-500/5 p-2 text-xs text-red-300">{error}</p>}
            <button
              onClick={confirm}
              disabled={!selected || !selectedGoal || saving}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl eyra-gradient text-white font-semibold text-sm disabled:opacity-40 hover:opacity-90 transition-opacity"
            >
              {saving
                ? <><Loader2 size={15} className="animate-spin" /> Saving your goal...</>
                : <><Sparkles size={15} /> Save goal and first task <ArrowRight size={14} /></>
              }
            </button>
            <p className="text-[10px] text-muted-foreground text-center mt-2">
              You can change this anytime in your Profile settings.
            </p>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
