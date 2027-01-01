import { Controller, Get, Inject, Param } from '@nestjs/common';
import type {
  CenterNameView,
  CenterView,
  FoodDriveReader,
  FoodDriveView,
  PossibleActions,
  ProductFamilyView,
  ProductView,
  StoreListView,
  StoreView,
  UnansweredStoreView,
  Viewer,
  WeighingView,
} from '@food-drive/food-drive-application';
import { SignedIn } from '../access/access.js';
import { CurrentViewer } from './current-viewer.js';
import { type Actions, FOOD_DRIVE_ACTIONS, FOOD_DRIVE_READER } from './food-drives.providers.js';

/** Every list is already reduced to what the viewer may see. */
@Controller('api')
export class FoodDrivesController {
  constructor(
    @Inject(FOOD_DRIVE_READER) private readonly reader: FoodDriveReader,
    @Inject(FOOD_DRIVE_ACTIONS) private readonly actions: Actions,
  ) {}

  @SignedIn()
  @Get('food-drives')
  foodDrives(): Promise<FoodDriveView[]> {
    return this.reader.foodDrives();
  }

  @SignedIn()
  @Get('centers')
  centerNames(@CurrentViewer() viewer: Viewer): Promise<CenterNameView[]> {
    return this.reader.centerNames(viewer);
  }

  /** For the buttons of the screens. The action itself is always checked again. */
  @SignedIn()
  @Get('food-drives/:foodDriveId/possible-actions')
  possibleActions(
    @CurrentViewer() viewer: Viewer,
    @Param('foodDriveId') foodDriveId: string,
  ): Promise<PossibleActions> {
    return this.actions.possible.execute(viewer, foodDriveId);
  }

  @SignedIn()
  @Get('food-drives/:foodDriveId/centers')
  centers(
    @CurrentViewer() viewer: Viewer,
    @Param('foodDriveId') foodDriveId: string,
  ): Promise<CenterView[]> {
    return this.reader.centers(viewer, foodDriveId);
  }

  @SignedIn()
  @Get('food-drives/:foodDriveId/store-lists')
  storeLists(
    @CurrentViewer() viewer: Viewer,
    @Param('foodDriveId') foodDriveId: string,
  ): Promise<StoreListView[]> {
    return this.reader.storeLists(viewer, foodDriveId);
  }

  @SignedIn()
  @Get('food-drives/:foodDriveId/stores')
  stores(
    @CurrentViewer() viewer: Viewer,
    @Param('foodDriveId') foodDriveId: string,
  ): Promise<StoreView[]> {
    return this.reader.stores(viewer, foodDriveId);
  }

  @SignedIn()
  @Get('food-drives/:foodDriveId/unanswered-stores')
  unansweredStores(
    @CurrentViewer() viewer: Viewer,
    @Param('foodDriveId') foodDriveId: string,
  ): Promise<UnansweredStoreView[]> {
    return this.reader.unansweredStores(viewer, foodDriveId);
  }

  @SignedIn()
  @Get('food-drives/:foodDriveId/stores/:storeId/weighings')
  weighings(
    @CurrentViewer() viewer: Viewer,
    @Param('foodDriveId') foodDriveId: string,
    @Param('storeId') storeId: string,
  ): Promise<WeighingView[]> {
    return this.reader.weighings(viewer, foodDriveId, storeId);
  }

  @SignedIn()
  @Get('product-families')
  productFamilies(): Promise<ProductFamilyView[]> {
    return this.reader.productFamilies();
  }

  @SignedIn()
  @Get('food-drives/:foodDriveId/products')
  products(@Param('foodDriveId') foodDriveId: string): Promise<ProductView[]> {
    return this.reader.products(foodDriveId);
  }

  @SignedIn()
  @Get('food-drives/:foodDriveId/products/:code')
  product(
    @Param('foodDriveId') foodDriveId: string,
    @Param('code') code: string,
  ): Promise<ProductView> {
    return this.reader.product(foodDriveId, code);
  }
}
