# Finance Tracker

A personal money app for iPhone and Android, built with Expo (React Native + TypeScript).
It covers day-to-day spending and income, credit cards and loans, EMI planning, bill reminders,
budgets, salary planning, savings goals, stocks and a crypto ledger.

**Your data stays on your phone.** There is no account, no server and no analytics. Everything is saved
on the device. The only network call the app can make is an optional "Refresh prices online" button on the
Crypto screen, which asks CoinGecko for coin prices (it sends coin names and your currency, nothing else).

## What is inside

| Area | What it does |
| --- | --- |
| **Home** | **Cash on hand** as the big number (bank + cash + wallets, ready to spend), then savings, what is left after the next 30 days, and net worth below it. A warning with a "Borrow" shortcut when your cash will not cover what is due. This month's income / spend / saved, quick add (including **To plan**), what is due soon, tips drawn from your own numbers |
| **Ledger** | Every transaction grouped by day. Filter by account, month and type, and search. Accounts: bank, savings, cash, UPI wallet, credit card, and manual assets (property, gold) |
| **Credit** | Card utilisation and minimum due, loan progress, **money you borrowed from people** (who, amount, interest, pay-back date, repayments), a **borrow planner** that says whether your cash covers the next 30 days of dues, **Repay first** (highest-rate, smallest-first or your own order, with extra monthly payment and debt-free date), **EMI planner** that works on the EMIs and cards you already have: what to pay first and why, where a lump sum or monthly extra does the most good, a part-payment calculator (keep the EMI and finish sooner, or lower the EMI), and plain suggestions to cut debt; plus a "check a new loan" calculator (affordability against income, prepayment effect, year-by-year) |
| **Wealth** | **Schemes** (monthly SIPs, recurring deposits, PPF, NPS, FDs, gold and chit schemes: instalment reminders, value, gain, growth estimate), savings goals with a monthly plan, a stock portfolio (average cost, unrealised and realised profit, allocation) and a crypto ledger (buy, sell, reward, fees) |
| **Plan** | Monthly budgets by category with a one-tap rebalance, needs / wants / savings split (50/30/20, 60/20/20, 70/20/10), salary split with "record salary" that moves money for you, reminders for bills, EMIs, cards, scheme instalments and money to pay back |
| **Customise** | Turn modules on or off, currency symbol (INR, USD, EUR, GBP), your own categories and need/want tagging, phone reminders and lead time, app lock (Face ID / fingerprint / passcode), hide balances, backup and restore, sample data |

Amounts use Indian digit grouping (12,34,567) when the currency is INR. Changing currency changes the symbol
and grouping only; it does not convert amounts.

## Run it on your phone

You need [Node.js](https://nodejs.org) 20 or newer on a computer, and the free **Expo Go** app on your phone
(App Store or Google Play). Phone and computer must be on the same Wi-Fi.

```bash
npm install
npx expo start
```

Scan the QR code: with the Camera app on iPhone, or from inside Expo Go on Android.

Expo Go is for trying the app. Phone notifications and the app lock are most reliable in a real build (below).

## Install it as a normal app

Builds are made in the cloud with [EAS](https://docs.expo.dev/build/introduction/), so you do not need Xcode or Android Studio.

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview   # gives you an .apk you can install directly
eas build -p ios --profile preview       # needs an Apple Developer account (paid) and your iPhone registered
```

Before you build, change `ios.bundleIdentifier` and `android.package` in `app.json` from the placeholder
`app.financetracker.mobile` to an id of your own.

Without a paid Apple account you can still run it on your iPhone through Expo Go, or build it yourself on a Mac with Xcode
(`npx expo run:ios`), which expires after 7 days unless you re-install.

## Install it on an iPhone with no computer (Home Screen web app)

The same code also builds as a web app that you add to the iPhone Home Screen. It opens full screen with its own icon, works without a signal, and keeps your data in the phone.

What you lose compared with the full phone app: bill-reminder notifications and the Face ID / passcode lock. Everything due still shows on the Plan screen.

One-time setup, all possible from a phone browser:

1. The repository must be **public** for free hosting (Settings, General, Danger Zone, Change visibility). The repository holds code only. Your money data never leaves your phone. A private repository works too if the account has GitHub Pro.
2. In the repository open **Settings, Pages**, and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab. The *Publish web app* run starts by itself when code is pushed to `main`; if it did not run, open it and tap **Run workflow**. Wait for the green tick (about 3 minutes).
4. The app is then at `https://<your-github-username>.github.io/finance-tracker/`.
5. Open that link in **Safari** on the iPhone, tap the Share button, then **Add to Home Screen**.
6. Start the app **from the new icon**, not from Safari. On iPhone the icon keeps its own storage, separate from Safari, so anything entered in Safari will not appear in the icon.

Keep a backup (Customise, Backup and restore). Deleting the icon or clearing website data erases the data inside it.

## Backups

The app keeps data only on the device, so losing or resetting the phone loses the data. Use
**Customise → Backup and restore** to share a copy of everything as text (save it in a private note or email it to yourself)
and paste it back to restore it, for example on a new phone.

## Developing

```bash
npm test             # unit tests for the money maths and data rules (node:test via tsx)
npm run typecheck    # tsc --noEmit
npx expo lint        # eslint
npx expo export --platform web   # quick browser build, handy for checking layouts
```

```
src/
  lib/      Pure TypeScript with no React: money and date formatting, EMI / payoff maths, balances,
            budgets, holdings, reminder dates, insights, state changes, backup, sample data. Fully unit tested.
  store/    One state object saved to AsyncStorage, wrapped in a React context with the actions screens call.
  ui/       Theme, icons, components (cards, chips, forms, charts), app lock, notification sync.
  app/      Screens. Expo Router: (tabs)/ are the five tabs, the other files are forms and modals.
```

How the numbers work:

- **Balances** are never stored. They are the opening balance plus every transaction. A credit card is stored as an amount owed, so a transfer *into* a card is a payment.
- **Reminders** are generated from your cards (minimum due), loans (EMI), scheme instalments, money you borrowed, salary and your own reminders. Paying an EMI or a card from the app marks it done.
- **EMI planner order** puts anything overdue first, then the highest interest rate, with interest-free debts last, because paying early on those saves nothing. Money borrowed from people has no EMI, so it is shown with its pay-back date and kept out of the monthly total.
- **Part-payments** are recorded as their own entry ("Part-payment · Car loan"). All of it comes off what you owe, and this month's EMI still shows as due. Lenders may charge a fee on fixed-rate loans, so check first. All figures are estimates from the balance, rate and EMI you entered.
- **To plan** (the "nil transfer") moves money from an account into a scheme or a goal. It is **not an expense**: it leaves your cash on hand but your net worth does not change, and it shows as "Also moved ₹X into schemes and goals" instead of spending. Deleting a scheme or goal sends that money back to the account it came from.
- **Scheme value** is what you typed (from your statement) plus any instalments recorded after that. If you never type a value, it is just what you put in.
- **Borrowing** adds money to the account you choose and to what you owe, so it is not income and net worth does not change. Repaying lowers the account and what you owe. Interest (simple, per year) is estimated; the interest you actually pay is recorded as an expense.
- **Borrow planner** walks through the next 30 days of bills, EMIs, instalments and income against your cash on hand, and tells you the day you would run short and by how much, with your savings accounts as an alternative.
- **Loan balance** drops by the principal part of each EMI you record; deleting that payment puts it back.
- **Stocks and crypto** use average cost. Prices are ones you type in (or refresh for crypto); until you set a price, the last trade price is used.

## What has and has not been tested

Checked automatically:

- 43 unit tests for the calculations and rules above, including different "today" dates such as the 31st and leap years.
- TypeScript and ESLint are clean.
- The app builds for web, iOS and Android.
- An automated browser run of the real screens: first-run, adding accounts, income, expenses, a card payment, a loan and an EMI payment, a goal, a scheme with an instalment, a To-plan transfer, money borrowed and repaid, the "you may be short" warning, the EMI planner (order, lump sum, part-payment recorded and the month's EMI still due), a crypto trade (including blocking a sale larger than the holding), saving across reloads, erase, restore, and sample data.
- Layout checked at 390 and 360 px wide.

**Not** tested on a physical iPhone or Android phone yet: phone notifications, Face ID / fingerprint lock, haptics, the share sheet used for backups,
keyboard behaviour on devices, and the CoinGecko price refresh. They use standard Expo modules, are written to fail safely (the app keeps working if any of them is unavailable), and should be the first things you try on your phone.
