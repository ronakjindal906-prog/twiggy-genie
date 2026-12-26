// Avoid showing proxy or hosting HTML to users when an API response is not JSON.
export async function readJsonResponse(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`The server returned an unexpected response (HTTP ${response.status}). Please try again later.`);
  }
}
