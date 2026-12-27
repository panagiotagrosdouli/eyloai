import React, { useState, useEffect } from 'react';
import { buildUserProfile } from '@/lib/second-brain';
import FutureMeDashboard from '@/components/futureme/FutureMeDashboard';
import FutureMeSetup from '@/components/futureme/FutureMeSetup';
import { Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { base44 } from '@/api/base44Client';
import {
  loadFutureMeGoal,
  removeFutureMeGoal,
  saveFutureMeGoal,
  readLocalFutureMeGoal,
  writeLocalFutureMeGoal,
  removeLocalFutureMeGoal,
} from '@/lib/future-me-storage.mjs';

export default function FutureMe() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [goal, setGoal] = useState(null);
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setLoading(false);
      return () => { active = false; };
    }

    (async () => {
      let savedGoal = null;
      try {
        savedGoal = await loadFutureMeGoal(base44.entities.LifeGoal, user.id);
        if (savedGoal) writeLocalFutureMeGoal(window.localStorage, user.id, savedGoal);
      } catch {
        savedGoal = readLocalFutureMeGoal(window.localStorage, user.id);
        if (savedGoal) setSyncMessage('Future Me is using the last saved browser copy. Reconnect to sync it across devices.');
      }

      try {
        const nextProfile = await buildUserProfile();
        if (active) {
          setGoal(savedGoal);
          setProfile(nextProfile);
          setLoading(false);
        }
      } catch {
        if (active) {
          setGoal(savedGoal);
          setLoading(false);
        }
      }
    })();

    return () => { active = false; };
  }, [user?.id]);

  const handleGoalSet = async (newGoal) => {
    if (!user?.id) throw new Error('Sign in again before saving your Future Me goal.');
    try {
      const saved = await saveFutureMeGoal(base44.entities.LifeGoal, user.id, newGoal);
      writeLocalFutureMeGoal(window.localStorage, user.id, saved);
      setSyncMessage('Saved to your EYLO workspace.');
      setGoal(saved);
    } catch (error) {
      // Keep the workflow usable during a short outage, but make the reduced
      // durability explicit instead of silently claiming a cloud save.
      writeLocalFutureMeGoal(window.localStorage, user.id, newGoal);
      setSyncMessage('Saved in this browser only. Reconnect and save again to sync across devices.');
      setGoal(newGoal);
      throw error;
    }
  };

  const handleResetGoal = async () => {
    if (!user?.id) return;
    try {
      await removeFutureMeGoal(base44.entities.LifeGoal, user.id);
      removeLocalFutureMeGoal(window.localStorage, user.id);
      setSyncMessage('Future Me goal removed from your EYLO workspace.');
    } catch {
      removeLocalFutureMeGoal(window.localStorage, user.id);
      setSyncMessage('The goal was removed from this browser. Reconnect to confirm cloud removal.');
    }
    setGoal(null);
  };

  if (loading) {
    return (
      <div className="eylo-page future-me-page flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="w-14 h-14 rounded-2xl eyra-gradient flex items-center justify-center mx-auto mb-4 animate-pulse-glow">
            <Sparkles size={22} className="text-white" />
          </div>
          <p className="text-sm font-semibold text-foreground">Loading your profile...</p>
          <p className="text-xs text-muted-foreground mt-1">Building your research intelligence context</p>
        </div>
      </div>
    );
  }

  if (!goal) {
    return <div className="eylo-page future-me-page"><FutureMeSetup profile={profile} onGoalSet={handleGoalSet} syncMessage={syncMessage} /></div>;
  }

  return <div className="eylo-page future-me-page">
    {syncMessage && <p role="status" className="mx-auto max-w-2xl px-4 pt-4 text-xs text-muted-foreground">{syncMessage}</p>}
    <FutureMeDashboard profile={profile} goal={goal} ownerId={user?.id} onResetGoal={handleResetGoal} />
  </div>;
}
