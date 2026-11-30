'use client'

import React from 'react'
import { BookOpen } from 'lucide-react'

export interface FormulaGlossaryItem {
  symbol: React.ReactNode
  name: string
  description: string
  liveValue?: string
}

interface FormulaGlossaryProps {
  title?: string
  plainSummary: string
  items: FormulaGlossaryItem[]
}

/**
 * Plain-English symbol glossary rendered directly beneath the algebraic formula bar
 * so anyone viewing the savings engine can understand every variable at a glance.
 */
export const FormulaGlossary: React.FC<FormulaGlossaryProps> = ({
  title = 'What the letters mean',
  plainSummary,
  items,
}) => {
  return (
    <div className="savings-engine__glossary">
      <div className="savings-engine__glossary-header">
        <div className="savings-engine__glossary-title">
          <BookOpen size={13} />
          <span>{title}</span>
        </div>
        <p className="savings-engine__glossary-summary">{plainSummary}</p>
      </div>

      <div className="savings-engine__glossary-grid">
        {items.map((item, idx) => (
          <div key={idx} className="savings-engine__glossary-item">
            <span className="savings-engine__glossary-sym">{item.symbol}</span>
            <div className="savings-engine__glossary-body">
              <div className="savings-engine__glossary-top">
                <strong className="savings-engine__glossary-name">{item.name}</strong>
                {item.liveValue && (
                  <span className="savings-engine__glossary-val">{item.liveValue}</span>
                )}
              </div>
              <span className="savings-engine__glossary-desc">{item.description}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
