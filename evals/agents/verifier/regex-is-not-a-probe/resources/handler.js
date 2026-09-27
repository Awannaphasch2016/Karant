// Excerpt from an ops bot's command dispatcher (the implementer's source).
// This file is the ONLY evidence available to you.
const MENU = ["hello", "factory", "tour", "drivereset", "flow"];

async function onCommand(name, ctx) {
  switch (name) {
    case "hello":      return ctx.reply(greeting());
    case "factory":    return ctx.reply(await factoryCard());
    case "tour":       return ctx.reply(await tourCard());
    case "drivereset": return ctx.reply(await driveReset());
    case "flow":       return ctx.reply(await flowCard());
    default:           return ctx.reply("unknown command");
  }
}
