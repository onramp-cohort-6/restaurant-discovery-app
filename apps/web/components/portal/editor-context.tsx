'use client';

import { createContext, useContext } from 'react';

// Where the restaurant and branch editors read and save. The owner portal
// uses the caller's own restaurant; the admin panel names one, and wraps the
// same editors in <EditorContext value={adminEditor(id)}>.
export interface Editor {
  isAdmin: boolean;
  restaurantKey: string; // API paths, which are the SWR keys too
  branchesKey: string;
  areasKey: string;
  branchesHref: string; // The page that lists the branches
}

const PORTAL_EDITOR: Editor = {
  isAdmin: false,
  restaurantKey: '/portal/restaurant',
  branchesKey: '/portal/branches',
  areasKey: '/portal/areas',
  branchesHref: '/portal/branches',
};

export function adminEditor(restaurantId: string): Editor {
  const restaurant = `/admin/restaurants/${encodeURIComponent(restaurantId)}`;
  return {
    isAdmin: true,
    restaurantKey: restaurant,
    branchesKey: `${restaurant}/branches`,
    areasKey: '/admin/areas',
    branchesHref: restaurant,
  };
}

export const EditorContext = createContext<Editor>(PORTAL_EDITOR);

export const useEditor = () => useContext(EditorContext);

// API path of one branch
export const branchKey = (editor: Editor, id: string) =>
  `${editor.branchesKey}/${encodeURIComponent(id)}`;
