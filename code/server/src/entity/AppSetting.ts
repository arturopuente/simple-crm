import { Entity, PrimaryColumn, Column } from "typeorm";

@Entity()
export class AppSetting {
    @PrimaryColumn("varchar")
    key: string;

    @Column("varchar")
    value: string;
}
