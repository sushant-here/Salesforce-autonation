import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom'
import { Mail, Users, LayoutDashboard, Zap } from 'lucide-react'
import IntentClassification from './pages/IntentClassification'
import ReferralExtraction from './pages/ReferralExtraction'
import LeadProcessor from './pages/LeadProcessor'

function Navigation() {
  const location = useLocation()

  const isActive = (path) => location.pathname === path

  return (
    <nav className="bg-indigo-600 text-white shadow-lg">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center space-x-2">
            <LayoutDashboard className="h-8 w-8" />
            <span className="font-bold text-xl">Scaling Social Proof Admin Campaigns</span>
          </div>
          <div className="flex space-x-2">
            <Link
              to="/"
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors ${
                isActive('/') ? 'bg-indigo-700' : 'hover:bg-indigo-500'
              }`}
            >
              <Zap className="h-5 w-5" />
              <span>Lead Processor</span>
            </Link>
            <Link
              to="/classify"
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors ${
                isActive('/classify') ? 'bg-indigo-700' : 'hover:bg-indigo-500'
              }`}
            >
              <Mail className="h-5 w-5" />
              <span>Classification</span>
            </Link>
            <Link
              to="/referrals"
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors ${
                isActive('/referrals') ? 'bg-indigo-700' : 'hover:bg-indigo-500'
              }`}
            >
              <Users className="h-5 w-5" />
              <span>Extraction</span>
            </Link>
          </div>
        </div>
      </div>
    </nav>
  )
}

function App() {
  return (
    <Router>
      <div className="min-h-screen bg-gray-50">
        <Navigation />
        <main className="max-w-7xl mx-auto px-4 py-8">
          <Routes>
            <Route path="/" element={<LeadProcessor />} />
            <Route path="/classify" element={<IntentClassification />} />
            <Route path="/referrals" element={<ReferralExtraction />} />
          </Routes>
        </main>
      </div>
    </Router>
  )
}

export default App
