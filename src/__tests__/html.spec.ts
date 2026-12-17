import { describe, it, expect } from 'vitest'
import { sanitize, htmlToText, parseFlowState } from '../lib/html'

describe('HTML sanitizer and flow_state parser', () => {
  it('parses valid flow_state HTML with allowlisted color', () => {
    const parsed = parseFlowState("<div style='color:red'>New Entry</div>")
    expect(parsed).toEqual({ text: 'New Entry', color: 'red' })
  })

  it('handles plain text flow_state without color', () => {
    expect(parseFlowState('Void')).toEqual({ text: 'Void', color: null })
  })

  it('rejects disallowed colors and strips XSS payloads', () => {
    const xss = `<img src=x onerror="alert(1)"><div style="color:expression(alert(1));background:url(evil)">Approved</div>`
    const parsed = parseFlowState(xss)
    expect(parsed.text).toBe('Approved')
    expect(parsed.color).toBeNull()
  })

  it('sanitizes label HTML preserving safe formatting tags and stripping scripts', () => {
    const clean = sanitize('<b>Format date:</b> dd-mm-yyyy<script>alert(1)</script><img src=x onerror=alert(1)>')
    expect(clean).toContain('<b>Format date:</b>')
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('onerror')
  })

  it('strips all tags in htmlToText', () => {
    expect(htmlToText('<b>Sales&nbsp;Order</b>')).toBe('Sales Order')
  })
})
