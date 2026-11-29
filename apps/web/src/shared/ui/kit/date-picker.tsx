"use client"

import { useState } from "react"
import { format } from "date-fns"
import { ko } from "date-fns/locale"
import { CalendarIcon } from "lucide-react"

import { cn } from "@shared/lib/cn"
import { Button } from "@shared/ui/kit/button"
import { Calendar } from "@shared/ui/kit/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@shared/ui/kit/popover"

/** 날짜 하나 고르기: 버튼을 누르면 달력이 뜨고, 고르면 닫힌다. */
function DatePicker({
  value,
  onChange,
  placeholder = "날짜를 골라요",
  className,
}: {
  value?: Date
  onChange: (d: Date | undefined) => void
  placeholder?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn("w-full justify-start font-normal", !value && "text-muted-foreground", className)}
        >
          <CalendarIcon />
          {value ? format(value, "yyyy년 M월 d일", { locale: ko }) : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={ko}
          selected={value}
          onSelect={(d) => {
            onChange(d)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

export { DatePicker }
