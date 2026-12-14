import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FilterTypes } from '@plugins/types/filterTypes';
import FilterBottomSheet from '../components/FilterBottomSheet';

jest.mock('@components/BottomSheet/BottomSheet', () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@components/index', () => ({
  Button: () => null,
  Menu: () => null,
}));
jest.mock('@hooks', () => ({
  useBoolean: require('@hooks/common/useBoolean').default,
}));
jest.mock('@hooks/persisted', () => ({
  useTheme: require('@hooks/persisted/useTheme').useTheme,
}));
jest.mock('@plugins/pluginManager', () => ({
  getFilterSuggestions: jest.fn(),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const options = [
  'Action',
  'Fantasy',
  'Final',
  'Funny',
  'Fire',
  'Farming',
  'Food',
].map(label => ({ label, value: `id-${label}` }));

it('shows at most five tags while typing and adds the picked one', () => {
  render(
    <FilterBottomSheet
      filterSheetRef={{ current: null }}
      pluginId="test"
      filters={{
        tags: {
          type: FilterTypes.MultiText,
          label: 'Tag',
          value: [],
          options,
        },
      }}
      setFilters={jest.fn()}
      clearFilters={jest.fn()}
    />,
  );
  expect(screen.queryAllByTestId('tagSuggestion')).toHaveLength(0);

  fireEvent.changeText(screen.getByTestId('multiTextInput'), 'f');
  expect(screen.getAllByTestId('tagSuggestion')).toHaveLength(5);

  fireEvent.press(screen.getByText('Fantasy'));
  expect(screen.queryAllByTestId('tagSuggestion')).toHaveLength(0);
  expect(screen.getByText('Fantasy')).toBeOnTheScreen();
});
