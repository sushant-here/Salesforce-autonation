import { RefreshCw } from 'lucide-react'

export default function LoadingSpinner({ text = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center space-x-2 text-indigo-600 py-4">
      <RefreshCw className="h-5 w-5 animate-spin" />
      <span>{text}</span>
    </div>
  )
}
