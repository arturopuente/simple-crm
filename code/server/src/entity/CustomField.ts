import { Entity, PrimaryGeneratedColumn, Column } from "typeorm";

@Entity()
export class CustomField {
    @PrimaryGeneratedColumn()
    id: number;

    @Column("varchar", { unique: true })
    name: string;

    @Column("varchar")
    label: string;

    @Column("varchar", { default: "lead" })
    entity: string;

    @Column("varchar", { default: "text" })
    type: string;
}
