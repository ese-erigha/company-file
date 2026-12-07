import { Button } from '../ui/button'
import { BUTTON_SIZE, BUTTON_VARIANT } from '../ui/button.constants'
import { ASK_TEXT, EXAMPLE_QUESTIONS } from './ask.constants'

type ExampleButtonsProps = {
  disabled: boolean
  onAsk(question: string): void
}

/** The three example questions. Each button sends that exact text. */
export function ExampleButtons({ disabled, onAsk }: ExampleButtonsProps) {
  return (
    <div>
      <p className="px-1 text-[13px] font-medium text-ink-soft">{ASK_TEXT.EXAMPLES}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {EXAMPLE_QUESTIONS.map((question) => (
          <Button
            key={question}
            variant={BUTTON_VARIANT.SECONDARY}
            size={BUTTON_SIZE.SM}
            disabled={disabled}
            className="h-auto max-w-full py-1.5 text-left whitespace-normal!"
            onClick={() => onAsk(question)}
          >
            {question}
          </Button>
        ))}
      </div>
    </div>
  )
}
