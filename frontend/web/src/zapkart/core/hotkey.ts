/** True on a Mac, iPhone or iPad, where shortcuts use ⌘ instead of Ctrl. */
export const isApple = (nav: Pick<Navigator, 'platform' | 'userAgent'> = navigator) => /Mac|iPhone|iPad|iPod/i.test(nav.platform || nav.userAgent);

/** How a shortcut is written on this computer: "⌘ K" on a Mac, "Ctrl K" on Windows and Linux. */
export const hotkeyText = (key: string, nav?: Pick<Navigator, 'platform' | 'userAgent'>) => `${isApple(nav) ? '⌘' : 'Ctrl'} ${key}`;
