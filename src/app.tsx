import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { DashboardHeader } from "./components/dashboard-header";
import { SettingsModal } from "./components/settings-modal";
import { StorageAlert } from "./components/storage-alert";
import { WelcomeModal } from "./components/welcome-modal";
import { BookmarkCard } from "./features/bookmarks/bookmark-card";
import { HabitCard } from "./features/habits/habit-card";
import { NotesCard } from "./features/notes/notes-card";
import { PomodoroCard } from "./features/pomodoro/pomodoro-card";
import { TodoCard } from "./features/todo/todo-card";
import { useDoubleShift } from "./lib/keyboard";
import { useProfileSyncStatus } from "./lib/profile-sync";
import { useLocalStorage } from "./lib/use-local-storage";
import { useSettings } from "./lib/use-settings";

/**
 * Bento dashboard shell:
 * - Left 2x2 (73.3% height): Todo (6-column Kanban / Calendar)
 * - Bottom row (26.7% height — reduced by 1/3): Bookmark + Notes
 * - Slim right column: Board Title/Settings + Pomodoro + Habits
 * - Double-tapping `Shift` toggles a full-screen white blur privacy veil.
 */
export function App() {
  const { settings, update } = useSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [welcomed, setWelcomed] = useLocalStorage("pt.welcomed", false);
  const [screenBlurred, setScreenBlurred] = useLocalStorage(
    "pt.tasks-hidden",
    false,
  );
  const syncStatus = useProfileSyncStatus();

  useDoubleShift(() => {
    setScreenBlurred((prev) => !prev);
  });

  useEffect(() => {
    if (!screenBlurred) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [screenBlurred]);

  return (
    <div className="min-h-screen p-2" inert={screenBlurred}>
      <div className="flex flex-col rounded-[2rem] bg-shell p-2 backdrop-blur-sm lg:h-[calc(100dvh-1rem)]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
          className="grid min-h-0 flex-1 grid-cols-1 gap-2 lg:grid-cols-[minmax(0,8fr)_minmax(0,8fr)_minmax(236px,3fr)] lg:grid-rows-[minmax(0,11fr)_minmax(0,11fr)_minmax(0,8fr)]"
        >
          <TodoCard className="min-h-[460px] lg:col-span-2 lg:row-span-2 lg:min-h-0" />

          {/* Right column: Board header + two-column Pomodoro + Habits. */}
          <div className="flex min-h-0 flex-col gap-2 lg:col-start-3 lg:row-span-3 lg:row-start-1">
            <DashboardHeader
              title={settings.boardTitle}
              onOpenSettings={() => setSettingsOpen(true)}
            />
            <PomodoroCard className="lg:shrink-0" />
            <HabitCard className="min-h-[220px] lg:min-h-0 lg:flex-1" />
          </div>

          <BookmarkCard className="min-h-[215px] lg:col-start-1 lg:row-start-3 lg:min-h-0" />
          <NotesCard className="min-h-[215px] lg:col-start-2 lg:row-start-3 lg:min-h-0" />
        </motion.div>
      </div>

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdate={update}
      />

      <WelcomeModal
        open={!welcomed && syncStatus.initialCheckDone}
        onClose={() => setWelcomed(true)}
      />

      <StorageAlert />

      <AnimatePresence>
        {screenBlurred ? (
          <motion.div
            data-pt-privacy-blur
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed inset-0 z-[100] bg-white/25 backdrop-blur-md"
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
