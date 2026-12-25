import { memo } from 'react'
import { useBridge, useStage } from '../../app/hooks'

export const Observation = memo(function Observation() {
  const bridge = useBridge()
  const auto = useStage((s) => s.auto)
  const fallback = useStage((s) => s.fallback)
  const spin = auto ? '停止旋转' : '自动旋转'
  return (
    <>
      <aside className="tools" aria-label="观察工具">
        <button
          id="spin"
          hidden={fallback}
          className="round"
          aria-pressed={auto}
          aria-label={spin}
          data-tip={spin}
          onClick={() => bridge.commands?.rotate(!auto)}
        >
          <svg>
            <use href="#rotate" />
          </svg>
        </button>
        <button
          id="photo"
          className="round"
          aria-label="拍摄当前形态"
          data-tip="拍摄当前形态"
          onClick={() => bridge.commands?.capture()}
        >
          <svg>
            <use href="#camera" />
          </svg>
        </button>
      </aside>
    </>
  )
})
