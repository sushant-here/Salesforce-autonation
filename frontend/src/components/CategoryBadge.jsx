const categoryColors = {
  // Referral Categories (Greens - High Priority)
  'Complete Referral': 'bg-green-100 text-green-800 border-green-400',
  'Incomplete Referral': 'bg-emerald-100 text-emerald-800 border-emerald-300',

  // Legacy Referral (for backwards compatibility)
  'Referral': 'bg-green-100 text-green-800 border-green-400',

  // Engagement Categories (Blues)
  'Direct Engagement': 'bg-blue-100 text-blue-800 border-blue-300',
  'Meeting Request': 'bg-indigo-100 text-indigo-800 border-indigo-300',

  // Follow Up Categories (Yellows/Oranges)
  'Follow Up Later': 'bg-amber-100 text-amber-800 border-amber-300',

  // Negative Categories (Reds)
  'Not Interested': 'bg-red-100 text-red-800 border-red-300',
  'Wrong Contact': 'bg-orange-100 text-orange-800 border-orange-300',

  // Support/Other Categories (Grays/Purples)
  'Support Request': 'bg-yellow-100 text-yellow-800 border-yellow-300',
  'Out of Office': 'bg-gray-100 text-gray-600 border-gray-300',
  'Miscellaneous Engagement': 'bg-purple-100 text-purple-800 border-purple-300',

  // Legacy (for backwards compatibility)
  'Miscellaneous': 'bg-purple-100 text-purple-800 border-purple-300',

  // Error state
  'Error': 'bg-red-200 text-red-900 border-red-400'
}

// Category icons for UI (optional usage)
const categoryIcons = {
  'Complete Referral': '✓',
  'Incomplete Referral': '○',
  'Direct Engagement': '💬',
  'Meeting Request': '📅',
  'Follow Up Later': '⏰',
  'Not Interested': '✗',
  'Wrong Contact': '↪',
  'Support Request': '🔧',
  'Out of Office': '🏖',
  'Miscellaneous Engagement': '📝'
}

export default function CategoryBadge({ category, showIcon = false }) {
  const colorClass = categoryColors[category] || 'bg-gray-100 text-gray-800 border-gray-300'
  const icon = showIcon ? categoryIcons[category] : null

  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium border ${colorClass}`}>
      {icon && <span className="mr-1">{icon}</span>}
      {category}
    </span>
  )
}

export { categoryColors, categoryIcons }
