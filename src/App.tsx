import { useEffect, useState } from 'react'
import { useStore } from './store'
import Sidebar from './components/Sidebar'
import Canvas from './components/Canvas'
import Inspector from './components/Inspector'
import Topbar from './components/Topbar'
import AnatomyPanel from './components/AnatomyPanel'
import PendingPanel from './components/PendingPanel'
import StoryPanel from './components/StoryPanel'
import PresentMode from './components/PresentMode'
import SetupScreen from './components/SetupScreen'
import './App.css'

export default function App() {
  const loadHypotheses = useStore(s => s.loadHypotheses)
  const pendingCount = useStore(s =>
    s.hypothesis?.pendingUpdates?.filter(u =>
      u.action === 'add_node' &&
      u.status === 'pending'
    ).length ?? 0
  )
  const storyCount = useStore(s => s.story.length)

  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    (localStorage.getItem('hs-theme') as 'dark' | 'light') ?? 'dark'
  )
  const [showRegions, setShowRegions] = useState(false)
  const [showPending, setShowPending] = useState(false)
  const [showStory, setShowStory] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [firstLaunch, setFirstLaunch] = useState<boolean | null>(null)

  useEffect(() => {
    fetch('/api/setup/status')
      .then(r => r.json())
      .then(d => {
        setFirstLaunch(d.firstLaunch)
        if (!d.firstLaunch) loadHypotheses()
      })
      .catch(() => { setFirstLaunch(false); loadHypotheses() })
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('hs-theme', theme)
  }, [theme])

  const handlePresent = () => {
    setShowStory(false)
    setPresenting(true)
    document.documentElement.classList.add('presenting')
  }

  const handleExitPresent = () => {
    setPresenting(false)
    document.documentElement.classList.remove('presenting')
  }

  // Right panel: priority order — pending > story > inspector
  const rightPanel = showPending
    ? <PendingPanel onClose={() => setShowPending(false)} />
    : showStory
      ? <StoryPanel onClose={() => setShowStory(false)} onPresent={handlePresent} />
      : <Inspector />

  if (firstLaunch === null) return null  // loading
  if (firstLaunch) return <SetupScreen onComplete={() => { setFirstLaunch(false); loadHypotheses() }} />

  return (
    <div className={`app${presenting ? ' presenting' : ''}`}>
      <Topbar
        onToggleTheme={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
        theme={theme}
        onShowRegions={() => setShowRegions(true)}
        onShowPending={() => { setShowPending(v => !v); setShowStory(false) }}
        onShowStory={() => { setShowStory(v => !v); setShowPending(false) }}
        pendingCount={pendingCount}
        storyCount={storyCount}
      />
      <div className="app-body">
        <Sidebar />
        <Canvas />
        {!presenting && rightPanel}
      </div>
      {showRegions && <AnatomyPanel onClose={() => setShowRegions(false)} />}
      {presenting && <PresentMode onClose={handleExitPresent} />}
    </div>
  )
}
