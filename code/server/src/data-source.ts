import "reflect-metadata";
import { DataSource, DataSourceOptions } from "typeorm";
import { Lead } from "./entity/Lead";
import { CustomField } from "./entity/CustomField";
import { Stage } from "./entity/Stage";
import { Opportunity } from "./entity/Opportunity";
import { AppSetting } from "./entity/AppSetting";

export const entities = [Lead, CustomField, Stage, Opportunity, AppSetting];

/**
 * Builds a DataSource for the app schema. Tests use this with an in-memory
 * database so every suite starts from a clean, isolated schema.
 */
export const createDataSource = (overrides: Partial<DataSourceOptions> = {}) =>
    new DataSource({
        type: "sqlite",
        database: "database.sqlite",
        synchronize: true,
        logging: false,
        entities,
        migrations: [],
        subscribers: [],
        ...overrides,
    } as DataSourceOptions);

export const AppDataSource = createDataSource();
