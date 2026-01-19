export default function ConfidenceBar({ confidence }) {
  const percentage = (confidence * 100).toFixed(0)

  let barColor = 'bg-green-500'
  if (confidence < 0.6) barColor = 'bg-red-500'
  else if (confidence < 0.8) barColor = 'bg-yellow-500'

  return (
    <div className="flex items-center space-x-2">
      <div className="w-24 bg-gray-200 rounded-full h-2">
        <div
          className={`${barColor} h-2 rounded-full transition-all duration-300`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="text-sm text-gray-700 w-10">{percentage}%</span>
    </div>
  )
}
