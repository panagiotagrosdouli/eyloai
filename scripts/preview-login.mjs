// Use only after requirePreview has verified the operator-approved origin.
export async function loginOnPreview(page, origin, destination, account) {
  const login = new URL('/login', origin);
  login.searchParams.set('from', destination);
  const assertLogin = () => {
    const current = new URL(page.url());
    if (current.origin !== origin || current.pathname !== login.pathname || current.username || current.password) {
      throw new Error('Unexpected Preview sign-in location.');
    }
  };
  try {
    const response = await page.goto(login.href);
    if (!response?.ok() || response.request().redirectedFrom()) throw new Error();
    assertLogin();
    await page.getByLabel('Email address').fill(account.email);
    assertLogin();
    await page.getByLabel('Password').fill(account.password);
    assertLogin();
    await page.getByRole('button', { name: 'Continue with password' }).click();
  } catch {
    // Playwright exceptions can include input values, invitation links or URLs.
    throw new Error('Preview sign-in failed. Check the approved test origin and account locally.');
  }
}

export async function closePreviewBrowser(context, browser) {
  const results = [];
  for (const resource of [context, browser]) {
    try { await resource.close(); } catch { results.push(false); }
  }
  if (results.length) throw new Error('Preview browser cleanup failed.');
}
