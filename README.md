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
| **Home** | Net worth, this month's income / spend / saved, quick add, what is due soon, salary split, budget watch, tips drawn from your own numbers |
| **Ledger** | Every transaction grouped by day. Filter by account, month and type, and search. Accounts: bank, savings, cash, UPI wallet, credit card, and manual assets (property, gold) |
| **Credit** | Card utilisation and minimum due, loan progress, **Repay first** (highest-rate, smallest-first or your own order, with extra monthly payment and debt-free date), **EMI planner** (affordability against income, prepayment effect, year-by-year) |
| **Wealth** | Savings goals with a monthly plan, a stock portfolio (average cost, unrealised and realised profit, allocation) and a crypto ledger (buy, sell, reward, fees) |
| **Plan** | Monthly budgets by category with a one-tap rebalance, needs / wants / savings split (50/30/20, 60/20/20, 70/20/10), salary split with "record salary" that moves money for you, reminders for bills, EMIs, cards and SIPs |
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
- **Reminders** are generated from your cards (minimum due), loans (EMI), salary and your own reminders. Paying an EMI or a card from the app marks it done.
- **Loan balance** drops by the principal part of each EMI you record; deleting that payment puts it back.
- **Stocks and crypto** use average cost. Prices are ones you type in (or refresh for crypto); until you set a price, the last trade price is used.

## What has and has not been tested

Checked automatically:

- 24 unit tests for the calculations and rules above, including different "today" dates such as the 31st and leap years.
- TypeScript and ESLint are clean.
- The app builds for web, iOS and Android.
- An automated browser run of the real screens: first-run, adding accounts, income, expenses, a card payment, a loan and an EMI payment, a goal, a crypto trade (including blocking a sale larger than the holding), saving across reloads, erase, restore, and sample data.
- Layout checked at 390 and 360 px wide.

**Not** tested on a physical iPhone or Android phone yet: phone notifications, Face ID / fingerprint lock, haptics, the share sheet used for backups,
keyboard behaviour on devices, and the CoinGecko price refresh. They use standard Expo modules, are written to fail safely (the app keeps working if any of them is unavailable), and should be the first things you try on your phone.
