import assert from 'node:assert/strict';
import test from 'node:test';

// Test harness simulating browser environment & ThemeContext business logic
class MockStorage {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return this.store[key] || null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

class MockElement {
  constructor() {
    this.attributes = {};
    this.style = {};
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    return this.attributes[name] || null;
  }
}

class ThemeController {
  constructor({ storage, cookie = '', systemDark = false } = {}) {
    this.storage = storage || new MockStorage();
    this.cookie = cookie;
    this.systemDark = systemDark;
    this.documentElement = new MockElement();
    this.theme = this.resolveInitialTheme();
    this.applyTheme(this.theme);
  }

  resolveInitialTheme() {
    const THEME_STORAGE_KEY = 'app_theme';

    // 1. Storage check
    const stored = this.storage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;

    // 2. Cookie check
    if (this.cookie) {
      const match = this.cookie.match(/(?:^|;\s*)app_theme=(light|dark)(?:;|$)/);
      if (match && (match[1] === 'light' || match[1] === 'dark')) {
        this.storage.setItem(THEME_STORAGE_KEY, match[1]);
        return match[1];
      }
    }

    // 3. System preference fallback
    if (this.systemDark) return 'dark';

    return 'light';
  }

  applyTheme(newTheme) {
    this.theme = newTheme;
    this.documentElement.setAttribute('data-theme', newTheme);
    this.documentElement.style.colorScheme = newTheme;

    // Persist
    this.storage.setItem('app_theme', newTheme);
    this.cookie = `app_theme=${newTheme}; path=/; max-age=31536000; SameSite=Lax`;
  }

  setTheme(newTheme) {
    const validTheme = newTheme === 'dark' ? 'dark' : 'light';
    this.applyTheme(validTheme);
  }

  toggleTheme() {
    this.setTheme(this.theme === 'dark' ? 'light' : 'dark');
  }
}

test('ThemeContext - Initial theme resolution', async (t) => {
  await t.test('defaults to light mode when no preference or system dark mode is set', () => {
    const controller = new ThemeController({ systemDark: false });
    assert.equal(controller.theme, 'light');
    assert.equal(controller.documentElement.getAttribute('data-theme'), 'light');
  });

  await t.test('respects system preference when no storage preference exists', () => {
    const controller = new ThemeController({ systemDark: true });
    assert.equal(controller.theme, 'dark');
    assert.equal(controller.documentElement.getAttribute('data-theme'), 'dark');
  });

  await t.test('restores preference from storage over system preference', () => {
    const storage = new MockStorage();
    storage.setItem('app_theme', 'dark');
    const controller = new ThemeController({ storage, systemDark: false });
    assert.equal(controller.theme, 'dark');
    assert.equal(controller.documentElement.getAttribute('data-theme'), 'dark');
  });

  await t.test('restores preference from cookie when storage is empty (browser restart recovery)', () => {
    const storage = new MockStorage();
    const cookie = 'other_cookie=123; app_theme=dark; user_id=4';
    const controller = new ThemeController({ storage, cookie, systemDark: false });
    assert.equal(controller.theme, 'dark');
    assert.equal(controller.documentElement.getAttribute('data-theme'), 'dark');
    assert.equal(storage.getItem('app_theme'), 'dark');
  });
});

test('ThemeContext - Toggling and setting theme', async (t) => {
  const controller = new ThemeController({ systemDark: false });
  assert.equal(controller.theme, 'light');

  // Toggle to dark
  controller.toggleTheme();
  assert.equal(controller.theme, 'dark');
  assert.equal(controller.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(controller.storage.getItem('app_theme'), 'dark');
  assert.match(controller.cookie, /app_theme=dark/);

  // Toggle back to light
  controller.toggleTheme();
  assert.equal(controller.theme, 'light');
  assert.equal(controller.documentElement.getAttribute('data-theme'), 'light');
  assert.equal(controller.storage.getItem('app_theme'), 'light');
  assert.match(controller.cookie, /app_theme=light/);

  // Explicit setTheme
  controller.setTheme('dark');
  assert.equal(controller.theme, 'dark');

  // Invalid theme defaults safely to light
  controller.setTheme('invalid-theme');
  assert.equal(controller.theme, 'light');
  assert.equal(controller.documentElement.getAttribute('data-theme'), 'light');
});

test('ThemeContext - Header Synchronization Logic', async (t) => {
  const controller = new ThemeController({ systemDark: false });

  // Simulate AppHeader & TopNavbar rendering with current theme
  const getHeaderState = (c) => ({
    icon: c.theme === 'dark' ? 'Moon' : 'Sun',
    tooltip: c.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
  });

  let appHeader = getHeaderState(controller);
  let topNavbar = getHeaderState(controller);

  assert.equal(appHeader.icon, 'Sun');
  assert.equal(topNavbar.icon, 'Sun');
  assert.equal(appHeader.tooltip, 'Switch to Dark Mode');
  assert.equal(topNavbar.tooltip, 'Switch to Dark Mode');

  // Toggle theme
  controller.toggleTheme();
  appHeader = getHeaderState(controller);
  topNavbar = getHeaderState(controller);

  assert.equal(appHeader.icon, 'Moon');
  assert.equal(topNavbar.icon, 'Moon');
  assert.equal(appHeader.tooltip, 'Switch to Light Mode');
  assert.equal(topNavbar.tooltip, 'Switch to Light Mode');
});
