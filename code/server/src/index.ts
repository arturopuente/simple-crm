import { createApp } from "./app";
import { AppDataSource } from "./data-source";
import { seedDatabase } from "./seed";

const PORT = Number(process.env.PORT ?? 3000);

const run = async () => {
    await AppDataSource.initialize();
    await seedDatabase();

    createApp(AppDataSource).listen(PORT, () => {
        console.log(`Server is running on http://localhost:${PORT}`);
    });
};

run().catch(error => {
    console.error("Failed to start server:", error);
    process.exit(1);
});
