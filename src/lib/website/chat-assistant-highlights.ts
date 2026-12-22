export const CHAT_ASSISTANT_SLUG = 'ki-chat-assistenten'

/** One still and matching hover loop per chat assistant feature, shared by both locales. */
export const chatAssistantHighlights = [
  ['Rund um die Uhr erreichbar', 'Available around the clock', 'chat-around-the-clock'],
  ['Chat auf Ihrer Website', 'Chat on your website', 'answers-real-questions'],
  ['Antworten aus Ihrem Wissen', 'Answers from your own information', 'own-information'],
  ['Terminbuchung', 'Appointment booking', 'appointment-booking'],
  ['Speichert nur das Nötige', 'Stores only what is needed', 'privacy-friendly'],
  ['Übergabe ans Team', 'Hands off to your team', 'team-handoff'],
].map(([de, en, artwork]) => ({
  slug: CHAT_ASSISTANT_SLUG,
  de,
  en,
  filename: `rheino-highlight-${artwork}.webp`,
}))
