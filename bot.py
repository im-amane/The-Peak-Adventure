"""Peak Adventure Telegram bot.

Token host ke environment variable BOT_TOKEN se aata hai — code me kabhi nahi.
Har reply poster image ke saath jata hai (repo ki concept images).
"""
import json
import os
import threading
from datetime import date
from pathlib import Path

from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update, WebAppInfo
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
)

BASE = Path(__file__).resolve().parent
DATA_FILE = BASE / "users.json"
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://the-peak-adventure-29f1.onbelmo.uk")

POSTERS = {
    "start": "anime_open_world_16_9.jpeg",
    "play": "16_9_3d_overworld_concept_darkrise_sci_fi.jpeg",
    "help": "anime_hero_rig_sheet.jpeg",
    "profile": "3d_2d_hero_rig_articulation_sheet.jpeg",
    "daily": "anime_pets_npcs.jpeg",
    "shop": "anime_boss_monsters.jpeg",
    "leaderboard": "16_9_2d_interior_boss_combat_concept.jpeg",
}

SHOP_ITEMS = {
    "potion": ("🧪 Health Potion", 50),
    "sword": ("⚔️ Crystal Sword", 500),
    "armor": ("🛡️ Peak Armor", 800),
    "pet": ("🐾 Baby Dragon Pet", 1500),
}

_lock = threading.Lock()


def load_users() -> dict:
    try:
        return json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_users(users: dict) -> None:
    DATA_FILE.write_text(json.dumps(users, ensure_ascii=False, indent=2), encoding="utf-8")


def get_user(users: dict, tg_user) -> dict:
    uid = str(tg_user.id)
    if uid not in users:
        users[uid] = {
            "name": tg_user.first_name or "Hero",
            "username": tg_user.username or "",
            "coins": 100,
            "xp": 0,
            "level": 1,
            "items": [],
            "last_daily": "",
            "streak": 0,
        }
    return users[uid]


def main_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [InlineKeyboardButton("🎮 Play Peak Adventure", web_app=WebAppInfo(url=WEBAPP_URL))],
            [
                InlineKeyboardButton("👤 Profile", callback_data="profile"),
                InlineKeyboardButton("🎁 Daily", callback_data="daily"),
            ],
            [
                InlineKeyboardButton("🛒 Shop", callback_data="shop"),
                InlineKeyboardButton("🏆 Leaderboard", callback_data="leaderboard"),
            ],
            [InlineKeyboardButton("❓ Help", callback_data="help")],
        ]
    )


def back_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [InlineKeyboardButton("🎮 Play", web_app=WebAppInfo(url=WEBAPP_URL))],
            [InlineKeyboardButton("⬅️ Back", callback_data="start")],
        ]
    )


async def send_poster(message, key: str, caption: str, keyboard=None):
    """Har reply poster ke saath; poster na mile to text fallback."""
    poster = BASE / POSTERS.get(key, POSTERS["start"])
    markup = keyboard or back_keyboard()
    if poster.exists():
        with poster.open("rb") as photo:
            await message.reply_photo(photo=photo, caption=caption[:1024], reply_markup=markup)
    else:
        await message.reply_text(caption, reply_markup=markup)


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    with _lock:
        users = load_users()
        user = get_user(users, update.effective_user)
        save_users(users)
    caption = (
        f"🏔️ Peak Adventure me swagat hai, {user['name']}!\n\n"
        "Crystal ruins, bosses, pets aur ek bada open world tumhara intezaar kar raha hai.\n"
        f"🪙 Coins: {user['coins']}   ⭐ Level: {user['level']}\n\n"
        "Neeche Play dabao aur adventure shuru karo!"
    )
    await send_poster(update.message, "start", caption, main_keyboard())


async def play(update: Update, context: ContextTypes.DEFAULT_TYPE):
    caption = "🎮 Peak Adventure ready hai!\nNeeche button dabao, game Telegram ke andar khul jayega."
    keyboard = InlineKeyboardMarkup(
        [[InlineKeyboardButton("🎮 Play Peak Adventure", web_app=WebAppInfo(url=WEBAPP_URL))]]
    )
    await send_poster(update.message, "play", caption, keyboard)


async def help_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE):
    caption = (
        "❓ Peak Adventure — Commands\n\n"
        "/start — Game shuru karo\n"
        "/play — Mini App kholo\n"
        "/profile — Apna hero dekho\n"
        "/daily — Roz ka inaam lo\n"
        "/shop — Items kharido\n"
        "/leaderboard — Top heroes\n"
        "/help — Ye madad"
    )
    await send_poster(update.message, "help", caption)


async def profile(update: Update, context: ContextTypes.DEFAULT_TYPE):
    with _lock:
        users = load_users()
        user = get_user(users, update.effective_user)
        save_users(users)
    items = ", ".join(SHOP_ITEMS[i][0] for i in user["items"] if i in SHOP_ITEMS) or "Abhi kuch nahi"
    caption = (
        f"👤 {user['name']} ka Hero\n\n"
        f"⭐ Level: {user['level']}\n"
        f"✨ XP: {user['xp']}\n"
        f"🪙 Coins: {user['coins']}\n"
        f"🔥 Daily streak: {user['streak']} din\n"
        f"🎒 Items: {items}"
    )
    await send_poster(update.message, "profile", caption)


async def daily(update: Update, context: ContextTypes.DEFAULT_TYPE):
    today = date.today().isoformat()
    with _lock:
        users = load_users()
        user = get_user(users, update.effective_user)
        if user["last_daily"] == today:
            caption = "🎁 Aaj ka inaam mil chuka hai bhai!\nKal phir aana, streak badhega 🔥"
        else:
            user["streak"] += 1
            reward = 100 + (user["streak"] - 1) * 20
            user["coins"] += reward
            user["xp"] += 10
            user["last_daily"] = today
            caption = (
                f"🎁 Daily inaam mila!\n\n🪙 +{reward} coins\n✨ +10 XP\n"
                f"🔥 Streak: {user['streak']} din\n🪙 Total coins: {user['coins']}"
            )
        save_users(users)
    await send_poster(update.message, "daily", caption)


async def shop(update: Update, context: ContextTypes.DEFAULT_TYPE):
    with _lock:
        users = load_users()
        user = get_user(users, update.effective_user)
        save_users(users)
    lines = [f"🛒 Peak Shop\n🪙 Tumhare coins: {user['coins']}\n"]
    rows = []
    for item_id, (name, price) in SHOP_ITEMS.items():
        owned = " ✅" if item_id in user["items"] else ""
        lines.append(f"{name} — {price} coins{owned}")
        if item_id not in user["items"]:
            rows.append([InlineKeyboardButton(f"{name} · {price} 🪙", callback_data=f"buy:{item_id}")])
    rows.append([InlineKeyboardButton("⬅️ Back", callback_data="start")])
    await send_poster(update.message, "shop", "\n".join(lines), InlineKeyboardMarkup(rows))


async def leaderboard(update: Update, context: ContextTypes.DEFAULT_TYPE):
    with _lock:
        users = load_users()
        get_user(users, update.effective_user)
        save_users(users)
    top = sorted(users.values(), key=lambda u: (u["xp"], u["coins"]), reverse=True)[:10]
    medals = ["🥇", "🥈", "🥉"]
    lines = ["🏆 Top Heroes\n"]
    for i, user in enumerate(top):
        mark = medals[i] if i < 3 else f"{i + 1}."
        lines.append(f"{mark} {user['name']} — ⭐ Lv {user['level']} · ✨ {user['xp']} XP · 🪙 {user['coins']}")
    if not top:
        lines.append("Abhi koi hero nahi hai. Pehle tum bano!")
    await send_poster(update.message, "leaderboard", "\n".join(lines))


async def on_button(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()
    data = query.data or ""
    # Callback ke liye message wahi hai; commands ko fake update jaisa chalao
    fake = Update(update.update_id, message=query.message)
    fake._effective_user = query.from_user  # type: ignore[attr-defined]
    if data.startswith("buy:"):
        item_id = data.split(":", 1)[1]
        name, price = SHOP_ITEMS.get(item_id, ("Item", 0))
        with _lock:
            users = load_users()
            user = get_user(users, query.from_user)
            if item_id in user["items"]:
                caption = f"{name} pehle se tumhare paas hai ✅"
            elif user["coins"] < price:
                caption = f"🪙 Coins kam hain bhai!\n{name} ke liye {price} chahiye, tumhare paas {user['coins']} hain.\n/daily se inaam lo!"
            else:
                user["coins"] -= price
                user["items"].append(item_id)
                caption = f"🎉 {name} kharid liya!\n🪙 Bache coins: {user['coins']}"
            save_users(users)
        await send_poster(query.message, "shop", caption)
        return
    handlers = {
        "start": start,
        "help": help_cmd,
        "profile": profile,
        "daily": daily,
        "shop": shop,
        "leaderboard": leaderboard,
    }
    handler = handlers.get(data)
    if handler:
        await handler(fake, context)


def run_bot() -> None:
    token = os.environ.get("BOT_TOKEN", "").strip()
    if not token:
        print("BOT_TOKEN nahi mila — bot band, sirf game server chalega.")
        return
    app = Application.builder().token(token).build()
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("play", play))
    app.add_handler(CommandHandler("help", help_cmd))
    app.add_handler(CommandHandler("profile", profile))
    app.add_handler(CommandHandler("daily", daily))
    app.add_handler(CommandHandler("shop", shop))
    app.add_handler(CommandHandler("leaderboard", leaderboard))
    app.add_handler(CallbackQueryHandler(on_button))
    print("Peak Adventure bot chal raha hai...")
    app.run_polling()


if __name__ == "__main__":
    run_bot()
