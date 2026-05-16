/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { useAuth } from './hooks/useAuth';
import { signInWithGoogle, auth } from './lib/firebase';
import { ScheduleView } from './components/ScheduleView';
import { SettingsView } from './components/SettingsView';
import { LogIn, Settings, Calendar as CalendarIcon, LogOut } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';

export default function App() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<'schedule' | 'settings'>('schedule');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center"
        >
          <div className="mb-6 flex justify-center">
            <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center">
              <CalendarIcon className="w-8 h-8 text-green-600" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Routine AI</h1>
          <p className="text-gray-500 mb-8">
            당신의 생활 패턴을 분석하여<br />스마트한 하루 일과를 계획해드립니다.
          </p>
          <button
            onClick={signInWithGoogle}
            className="w-full flex items-center justify-center gap-3 bg-white border border-gray-300 text-gray-700 font-medium py-3 px-4 rounded-xl hover:bg-gray-50 transition-colors"
          >
            <LogIn className="w-5 h-5" />
            Google로 시작하기
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FDFDFD] flex flex-col max-w-md mx-auto shadow-2xl">
      {/* Header */}
      <header className="px-6 pt-8 pb-4 flex justify-between items-center bg-white sticky top-0 z-10">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-gray-400">안녕하세요,</span>
          <span className="text-lg font-bold text-gray-900">{user.displayName}님</span>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={() => auth.signOut()}
            className="p-2 text-gray-400 hover:text-red-500 transition-colors"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-6 pb-24">
        <AnimatePresence mode="wait">
          {activeTab === 'schedule' ? (
            <motion.div
              key="schedule"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
            >
              <ScheduleView user={user} />
            </motion.div>
          ) : (
            <motion.div
              key="settings"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <SettingsView user={user} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white/80 backdrop-blur-md border-t border-gray-100 flex justify-around items-center py-4 px-6 z-20">
        <button
          onClick={() => setActiveTab('schedule')}
          className={cn(
            "flex flex-col items-center gap-1 transition-colors",
            activeTab === 'schedule' ? "text-green-600" : "text-gray-400 hover:text-gray-600"
          )}
        >
          <CalendarIcon className="w-6 h-6" />
          <span className="text-[10px] font-bold">일과</span>
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={cn(
            "flex flex-col items-center gap-1 transition-colors",
            activeTab === 'settings' ? "text-green-600" : "text-gray-400 hover:text-gray-600"
          )}
        >
          <Settings className="w-6 h-6" />
          <span className="text-[10px] font-bold">설정</span>
        </button>
      </nav>
    </div>
  );
}
