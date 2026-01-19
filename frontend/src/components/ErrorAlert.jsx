import { AlertCircle, X } from 'lucide-react'

export default function ErrorAlert({ message, onClose }) {
  if (!message) return null

  return (
    <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between text-red-700">
      <div className="flex items-center space-x-2">
        <AlertCircle className="h-5 w-5 flex-shrink-0" />
        <span>{message}</span>
      </div>
      {onClose && (
        <button onClick={onClose} className="p-1 hover:bg-red-100 rounded">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
