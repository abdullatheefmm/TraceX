import { create } from 'zustand';

// Load persisted user from localStorage on startup
const savedUser = (() => {
  try {
    const raw = localStorage.getItem('tracex_user');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
})();

export const useStore = create((set) => ({
  // Authentication state — persisted across refresh
  user: savedUser,
  setUser: (user) => {
    if (user) {
      localStorage.setItem('tracex_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('tracex_user');
      localStorage.removeItem('tracex_token');
    }
    set({ user });
  },

  // Missing persons reports
  missingPersons: [],
  addMissingPerson: (person) =>
    set((state) => ({
      missingPersons: [...state.missingPersons, person]
    })),

  // Sightings reports
  sightings: [],
  addSighting: (sighting) =>
    set((state) => ({
      sightings: [...state.sightings, sighting]
    })),

  // Aadhar data
  aadharData: [],
  setAadharData: (data) => set({ aadharData: data }),
}));