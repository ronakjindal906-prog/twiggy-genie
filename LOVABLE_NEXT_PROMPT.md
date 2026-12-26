# Lovable follow-up prompt

Paste the following into the existing [Lovable project](https://lovable.dev/projects/b0af5be1-d7df-44d3-ba0b-1dc262df4bde) when generation credits are available.

~~~text
Polish the existing Twiggy Genie interface for a competition demo. Keep the current visual identity exactly recognizable: warm ivory surfaces, forest green, saffron accents, editorial serif headings, food photography, rounded cards, and the existing navigation and layout.

Focus on the frontend experience only. Improve responsive spacing on mobile, keyboard focus and accessible labels, loading and empty states, and clear error messages. Make the menu, Genie chat, live cart, bill review, explicit confirmation, and order timeline easy to demonstrate. Preserve the current component structure and interactions. Use realistic Indian food examples and avoid invented prices or delivery times.

Keep existing API integrations and their request and response shapes intact. Do not replace live data with mock data, add a new backend, or change ordering behavior. Check desktop and mobile layouts and summarize the files changed. Export the updated codebase when finished.
~~~

The GitHub repository is the project source of truth. Review any Lovable export before applying frontend changes to `web/src`; the existing server and API adapter need to remain connected. The prompt has not been run because the Lovable project reported that generation was paused.
