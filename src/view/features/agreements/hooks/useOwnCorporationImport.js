import useBoardCompanyImport from './useBoardCompanyImport.js';
import fixedCompaniesClient from '../../../../shared/fixedCompaniesClient.js';
import { normalizeCompanyIndustry } from '../../../../shared/fixedCompanies.js';
import { selectOwnCorporationsForBoard, placeOwnCorporationEntries } from '../../../../shared/agreements/ownCorporationImport.js';

const validateImport = (context) => {
  try {
    normalizeCompanyIndustry(context.fileType);
    return '';
  } catch {
    return '공고정보 입력에서 공종을 선택하고 반영해 주세요.';
  }
};
const loadCompanies = async (context) => selectOwnCorporationsForBoard(await fixedCompaniesClient.load(), context);

export default function useOwnCorporationImport(options) {
  return useBoardCompanyImport({ ...options, loadCompanies, validateImport,
    placeEntries: placeOwnCorporationEntries, title: '우리법인 불러오기' });
}
