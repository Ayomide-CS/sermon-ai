#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/89ab85a10f90b5f795a47c29ada271d0264e0b8406b07385d997c68187ffe454/contract';
import startContract from '../../snapshots/89ab85a10f90b5f795a47c29ada271d0264e0b8406b07385d997c68187ffe454/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/9e274dff6be280fb1eca4afdc0d35d9b7305b0310a9e896ace75f01c61223eab/contract';
import endContract from '../../snapshots/9e274dff6be280fb1eca4afdc0d35d9b7305b0310a9e896ace75f01c61223eab/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'SavedNote',
        column: col('isPinned', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
