import { ViewTransition, type ReactNode } from 'react'

/*
 * Moving between the auth pages (Sign in ⇄ Create account, Forgot password, back to Sign in, ...)
 * animates the auth card (CSS in globals.css, "Auth card"). Links between these pages tag their
 * navigation with transition types (authLink), and the card's <ViewTransition> boundaries animate
 * only for these; every other navigation stays instant.
 */

/**
 * Transition types for a link to another auth page. `resizes`: one of the two cards is wide (Sign
 * in, Create account, with the photo panel) and the other narrow.
 */
export function authLink(direction: 'forward' | 'back', resizes = false) {
  return resizes ? [`auth-${direction}`, 'auth-resize'] : [`auth-${direction}`]
}

const share = {
  'auth-forward': 'auth-switch auth-forward',
  'auth-back': 'auth-switch auth-back',
  'auth-resize': 'auth-resize',
  default: 'none',
}

/**
 * Names one part of the auth card so it carries over (moves, resizes) to the next auth page. A
 * part only animates when the next page has a part of the same name.
 */
export function AuthSwitchPart({ name, children }: { name: string; children: ReactNode }) {
  return (
    <ViewTransition name={name} share={share} default="none">
      {children}
    </ViewTransition>
  )
}
