import MarkdownBody from './MarkdownBody'
import ChartWidget from './rich/ChartWidget'
import ChecklistWidget from './rich/ChecklistWidget'
import ChoiceWidget from './rich/ChoiceWidget'
import { parseRichContent } from '../utils/parseRichContent'

function WidgetBlock({ widget, onInteract, disabled }) {
  if (widget.type === 'chart') {
    return <ChartWidget widget={widget} />
  }
  if (widget.type === 'checklist') {
    return <ChecklistWidget widget={widget} onSubmit={onInteract} disabled={disabled} />
  }
  if (widget.type === 'choice') {
    return <ChoiceWidget widget={widget} onSubmit={onInteract} disabled={disabled} />
  }
  return null
}

export default function RichMessage({ content, tone = 'dark', onInteract, interactDisabled }) {
  const segments = parseRichContent(content)

  return (
    <div className="space-y-1">
      {segments.map((seg, i) =>
        seg.type === 'markdown' ? (
          <MarkdownBody key={`md-${i}`} tone={tone} content={seg.content} />
        ) : (
          <WidgetBlock
            key={`w-${i}-${seg.widget.type}`}
            widget={seg.widget}
            onInteract={onInteract}
            disabled={interactDisabled}
          />
        )
      )}
    </div>
  )
}
