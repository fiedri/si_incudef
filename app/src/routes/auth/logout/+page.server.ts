import { redirect, type Actions } from "@sveltejs/kit";
import { registrarEvento } from "$lib/server/bitacora";

export const actions: Actions = {
  default: async (event) => {
    if (event.locals.user) {
      await registrarEvento(event, {
        modulo: "auth",
        accion: "logout",
        descripcion: "Cerró sesión",
      });
    }
    event.cookies.delete('session', { path: '/' });
    event.locals.user = null
		throw redirect(303, '/auth/login');
  },
};
