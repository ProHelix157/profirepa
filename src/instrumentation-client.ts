import { initBotId } from "botid/client/core";

initBotId({
  protect: [{ path: "/api/tickets", method: "POST", advancedOptions: { checkLevel: "basic" } }],
});
