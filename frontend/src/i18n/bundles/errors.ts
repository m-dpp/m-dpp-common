import { bundle } from "../translate";

/**
 * Messages the front-end composes itself when a request fails. Text a server
 * sends (`detail`) is shown as it arrives and is not in here.
 */
export const errors = bundle({
  en: {
    httpStatus: "HTTP {status}",
  },
  nl: {
    httpStatus: "HTTP-fout {status}",
  },
});
