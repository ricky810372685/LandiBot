# LandiBot

LandiBot is a trip planner that runs on your computer. Browse places to visit, save your favorites, and build a day-by-day itinerary around the reservations you already have.

Try the five-day Kyoto trip to see how it works. A pottery workshop and a tea ceremony compete for the same afternoon. You can pick one, keep the other as an alternative, and review the rest of the day before confirming your plans.

## Run locally

Use **Node.js 24.15 or later in the 24.x series** with npm. Download or clone this repository, open a terminal in its top-level folder, and run the following commands.

```sh
npm ci --prefix server
npm ci --prefix web
npm run build --prefix web
npm start --prefix server
```

Open [LandiBot in your browser](http://127.0.0.1:48180). No account or API key is required to try the sample trips. The interface opens in English.

Keep the terminal open while you use the app. Press **Ctrl+C** to stop it. To return to your saved trips, run `npm start --prefix server` again.

## Plan a trip

1. Choose a destination, enter your dates or trip length, and select **Start exploring**.
2. Browse sights, food, stays, and experiences. Use the heart to save a place, or switch to **Grid view** to compare several at once.
3. Select **Plan my trip**. Review any scheduling conflicts, then adjust the order or timing of individual stops.
4. Check your bookings, budget, and preparation list before you confirm the itinerary.

LandiBot tracks reservations you enter. It does not book or pay for travel. Sample bookings are fictional, and travel times are estimates. Check opening hours, prices, and availability with each venue.

## Your data

The local server keeps trips and settings in a SQLite database in your user data folder. **Reset demo trips** replaces your saved trips with the original examples. Use a separate database if you want to experiment without changing an existing plan.

Live place searches send destination queries to public map and photo services. Google Maps and email reminders are optional. [Local setup and development](docs/setup.md) explains how these features work, where your files live, and how to run the tests.

## Project layout

- [Web app](web/) — React interface, sample trips, and translations.
- [Local server](server/) — Node.js API, SQLite storage, place discovery, and reminder scheduling.
- [Photo credits](docs/photos.md) — Sources, creators, and licenses for the catalog images.

## License

LandiBot’s source code is available under the [MIT License](LICENSE).

This license does not cover images. The original permissions and license terms apply to each image, including resized copies and thumbnails. See [Photo credits and permissions](docs/photos.md) for details.
